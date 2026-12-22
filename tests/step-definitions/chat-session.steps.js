/**
 * @file Signing in and out of the chat app, and who is signed in. Each sign-in is a new device of the account: when the
 * account has signed in before, the app asks to confirm its identity, and the step resets it with the account's
 * password, as a person without another device or a recovery key does.
 */
const { Before, Given, When, Then } = require('@cucumber/cucumber');
const h = require('./chat-helpers');

// webship-js fills the selector registry in its own Before hook, which is registered first: the preset's names are
// added after it, so the project's own names win.
Before(function () {
  h.mergeSelectorPreset(this);
  this.__chatHandle = null;
});

/**
 * Opens the sign-in page in a new browser session (no account signed in), fills its form and presses "Sign in".
 *
 * @param {object} world - The cucumber World.
 * @param {string} username - The user name.
 * @param {string} password - The password.
 */
async function submitSignIn(world, username, password) {
  // The app keeps a session in the browser's storage: a new sign-in starts from an empty browser.
  await world.replaceContext({ storageState: undefined });
  await h.openPage(world, '#/login');
  const button = world.page.getByRole('button', { name: 'Sign in', exact: true });
  await h.shown(world, button, {
    message: 'There is no sign-in form on the sign-in page of the app.',
    found: async () => h.headings(world),
    hint: 'check launchUrl in cucumber.js: it is the address of the chat app.',
  }, 'page');
  await h.fillLocator(world.page, world.page.getByRole('textbox', { name: 'Username', exact: true }), username, 'Username');
  await h.fillLocator(world.page, world.page.getByRole('textbox', { name: 'Password', exact: true }), password, 'Password');
  await h.clickLocator(world.page, button, 'Sign in', { world });
}

/**
 * Signs in as an account of worldParameters.users, confirms the new device's identity when the app asks (by resetting
 * it with the password), closes the notices of a new session and proves the session from the "User menu", which names
 * the account's chat address.
 *
 * @param {object} world - The cucumber World.
 * @param {string} handle - The handle of the account.
 */
async function signIn(world, handle) {
  const user = h.account(world, handle);
  await submitSignIn(world, user.username, user.password);
  const page = world.page;
  const confirm = page.getByRole('heading', { name: 'Confirm your digital identity', exact: true });
  const error = page.locator(h.sel(world, 'chat login error'));
  try {
    await h.userMenu(world).or(confirm).or(error).first().waitFor({ state: 'visible', timeout: h.waitBudget(world, 'page') });
  } catch (e) {
    if (!h.isTimeout(e)) throw e;
    throw h.failure(page, `The sign-in as "${handle}" did not open a session.`, {
      found: await h.headings(world),
      hint: 'check that the homeserver answers at launchUrl and that the build made the account.',
    });
  }
  if (await error.filter({ visible: true }).count()) {
    throw h.failure(page, `The sign-in as "${handle}" was refused.`, {
      found: `the sign-in page says "${await h.loginError(world)}"`,
      hint: 'check the user name and the password of the account in worldParameters.users, and that the build made it (ACCOUNTS_ONLY=1 .github/scripts/build-ddev-site.sh makes the accounts again).',
    });
  }
  if (await confirm.filter({ visible: true }).count()) {
    await h.press(world, page.getByRole('main'), "Can't confirm?");
    // The question comes as a dialog ("You need to reset your digital identity") when the account has no other device,
    // or in the page ("Can't confirm? You'll need to reset your digital identity.") when it has.
    const resetHeading = page.getByRole('heading', { name: /need to reset your digital identity/ });
    const reset = h.dialog(world).filter({ has: resetHeading }).or(page.getByRole('main').filter({ has: resetHeading }));
    await h.press(world, reset, 'Continue');
    const ask = h.dialog(world).filter({ has: page.getByRole('textbox', { name: 'Password', exact: true }) });
    await h.shown(world, ask, { message: 'The app did not ask for the password to reset the identity of the new device.', found: async () => h.headings(world) }, 'step');
    await h.fillLocator(page, ask.getByRole('textbox', { name: 'Password', exact: true }), user.password, 'Password');
    await h.press(world, ask, 'Continue');
  }
  const who = await h.signedInAs(world);
  if (who !== user.id) {
    throw h.failure(page, `The sign-in as "${handle}" did not open a session of "${user.id}".`, {
      found: who ? `the user menu names "${who}"` : `no user menu; ${await h.headings(world)}`,
      hint: 'set worldParameters.chat.serverName when the homeserver\'s name is not the host of launchUrl.',
    });
  }
  await h.closeNotices(world);
  world.__chatHandle = handle;
}

/**
 * Sign in through the sign-in form as an account of worldParameters.users, by its handle, and prove the session from
 * the user menu (it names the account's chat address). A new device of an account that signed in before has its
 * identity reset with the account's password, as the app asks.
 *
 * Example #1: When I log in as "alice"
 * Example #2: When I log in as "bob"
 * Example #3: And we log in as "alice"
 * Example #4: When log in as "bob"
 * Example #5: Then I log in as "alice"
 */
When(/^(?:I |we )*log in as "([^"]*)"$/, async function (handle) {
  await signIn(this, handle);
});

/**
 * A session of an account of worldParameters.users, opened through the sign-in form, as the first step of a scenario.
 *
 * Example #1: Given I am logged in as "alice"
 * Example #2: Given I am logged in as "bob"
 * Example #3: Given we are logged in as "alice"
 * Example #4: Given am logged in as "bob"
 * Example #5: And I am logged in as "alice"
 */
Given(/^(?:I |we )*(?:am|are) logged in as "([^"]*)"$/, async function (handle) {
  await signIn(this, handle);
});

/**
 * Try to sign in as an account of worldParameters.users with a password that is not its own: the step only fills and
 * sends the form; the next step says what the page should show.
 *
 * Example #1: When I try to log in as "alice" with a wrong password
 * Example #2: When I try to log in as "bob" with a wrong password
 * Example #3: And we try to log in as "alice" with a wrong password
 * Example #4: When try to log in as "bob" with a wrong password
 * Example #5: Given I try to log in as "alice" with a wrong password
 */
When(/^(?:I |we )*try to log in as "([^"]*)" with a wrong password$/, async function (handle) {
  const user = h.account(this, handle);
  await submitSignIn(this, user.username, `${user.password}-not-it`);
});

/**
 * Try to sign in with a user name and a password the scenario gives (for the refusals).
 *
 * Example #1: When I try to log in with the username "nobody" and the password "Not-the-password-1"
 * Example #2: When I try to log in with the username "alice" and the password "wrong"
 * Example #3: And we try to log in with the username "visitor" and the password "123"
 * Example #4: When try to log in with the username "bob" and the password "not-it"
 * Example #5: Given I try to log in with the username "someone" and the password "secret"
 */
When(/^(?:I |we )*try to log in with the username "([^"]*)" and the password "([^"]*)"$/, async function (username, password) {
  await submitSignIn(this, username, password);
});

/**
 * The sign-in form refused what it was sent, with an error that holds the text given ("Incorrect username and/or
 * password."), and no session is open.
 *
 * Example #1: Then the login should be refused with "Incorrect username and/or password."
 * Example #2: Then the login should be refused with "Incorrect username"
 * Example #3: And the login should be refused with "and/or password"
 * Example #4: Then login should be refused with "Incorrect username and/or password."
 * Example #5: Then the login should be refused with "Incorrect"
 */
Then(/^(?:the )*login should be refused with "([^"]*)"$/, async function (message) {
  const said = this.page.locator(h.sel(this, 'chat login error')).filter({ hasText: message });
  try {
    await said.first().waitFor({ state: 'visible', timeout: h.waitBudget(this, 'step') });
  } catch (e) {
    if (!h.isTimeout(e)) throw e;
    if (await h.userMenu(this).count()) {
      throw h.failure(this.page, 'The login was not refused: a session is open.', {
        found: `the user menu names "${await h.signedInAs(this)}"`,
        hint: 'check the values the scenario gives; a refusal needs a wrong one.',
      });
    }
    const text = await h.loginError(this);
    throw h.failure(this.page, `The login form does not say "${message}".`, {
      found: text ? `it says "${text}"` : 'no error at all',
      hint: 'use the error as the form shows it above its fields, letter case included.',
    });
  }
});

/**
 * A session is open (as an account of worldParameters.users, when named), or none is ("not"): read from the user menu,
 * which names the chat address of the account.
 *
 * Example #1: Then I should be logged in as "alice"
 * Example #2: Then I should be logged in
 * Example #3: Then I should not be logged in
 * Example #4: And we should be logged in as "bob"
 * Example #5: Then should not be logged in
 */
Then(/^(?:I |we )*should( not)* be logged in(?: as "([^"]*)")?$/, async function (negate, handle) {
  const who = await h.signedInAs(this);
  if (negate) {
    if (who) throw h.failure(this.page, 'A session is open, and it should not be.', { found: `the user menu names "${who}"`, hint: 'sign out first: When I log out' });
    return;
  }
  if (!who) throw h.failure(this.page, handle ? `No session is open as "${handle}".` : 'No session is open.', { found: await h.headings(this), hint: 'sign in first: Given I am logged in as "alice"' });
  if (handle) {
    const wanted = h.account(this, handle).id;
    if (who !== wanted) throw h.failure(this.page, `No session is open as "${handle}".`, { found: `the user menu names "${who}"`, hint: `sign in as that account: When I log in as "${handle}"` });
  }
});

/**
 * Sign out, as the app offers it: the user menu's "Sign out" when it has one, else "All settings" and "Remove this
 * device" (the app warns that the device is the account's only one: the step removes it anyway). Then the session must
 * have ended: the welcome or sign-in page shows.
 *
 * Example #1: When I log out
 * Example #2: And we log out
 * Example #3: When log out
 * Example #4: Then I log out
 * Example #5: And I log out
 */
When(/^(?:I |we )*log out$/, async function () {
  const page = this.page;
  const menu = h.userMenu(this);
  await h.shown(this, menu, {
    message: 'There is no user menu to sign out from: nobody is signed in on this page.',
    hint: 'sign in first: Given I am logged in as "alice"',
  }, 'page');
  await h.closeNotices(this);
  await h.clickLocator(page, menu, 'User menu', { world: this });
  const opened = page.getByRole('menu', { name: 'User menu' });
  const signOut = opened.getByRole('menuitem', { name: 'Sign out', exact: true });
  if (await h.ifShown(signOut, h.noticeWait(this))) {
    await h.clickLocator(page, signOut, 'Sign out', { world: this });
  } else {
    await h.press(this, opened, 'All settings');
    await h.press(this, h.dialog(this, /^Settings: /), 'Remove this device');
  }
  // The app asks once more when the device holds the only keys of the account's encrypted chats.
  const anyway = h.dialog(this).getByRole('button', { name: /^(Remove this device anyway|Sign out|I don't want my encrypted messages)$/ });
  await h.ifShown(anyway, h.waitBudget(this, 'lookup'), (button) => h.clickLocator(page, button, 'the button that signs out anyway', { world: this }));
  const out = page.getByRole('link', { name: 'Sign in', exact: true }).or(page.getByRole('button', { name: 'Sign in', exact: true }));
  await h.shown(this, out, { message: 'The session did not end: the welcome or sign-in page did not show.', found: async () => h.headings(this) }, 'page');
  this.__chatHandle = null;
});

/**
 * Close what the app lays over the page for a moment, as a person does: the notices at the foot of the room list
 * ("Back up your chats": "Not now"; a browser or notifications notice: "Dismiss") and a tip ("Ok"). Each is looked for
 * for worldParameters.chat.noticeWait; none at all is fine. The pack's own steps do this before they act; a scenario
 * needs it before a built-in step that clicks near the foot of the room list.
 *
 * Example #1: When I close the notices
 * Example #2: And we close the notices
 * Example #3: When close the notices
 * Example #4: Then I close the notices
 * Example #5: Given I close the notices
 */
When(/^(?:I |we )*close the notices$/, async function () {
  await h.closeNotices(this);
});
