/**
 * @file Members and invites: inviting an account of the users registry to the room open now, the invites an account
 * has, accepting or declining one, and the member list of a room.
 */
const { When, Then } = require('@cucumber/cucumber');
const h = require('./chat-helpers');

/**
 * Invite an account of worldParameters.users to the room open now: the member list's "Invite", the account's chat
 * address typed into the search box, its suggestion picked by the account's display name, then "Invite" (and "Invite"
 * again when the app asks about a new contact).
 *
 * Example #1: When I invite "bob" to the room
 * Example #2: And we invite "alice" to the room
 * Example #3: When invite "bob" to the room
 * Example #4: Then I invite "bob" to the room
 * Example #5: Given I invite "alice" to the room
 */
When(/^(?:I |we )*invite "([^"]*)" to the room$/, async function (handle) {
  const page = this.page;
  const user = h.account(this, handle);
  const members = await h.memberList(this);
  await h.press(this, page.getByRole('complementary').filter({ has: members }), 'Invite');
  const form = h.dialog(this, /^Invite to /);
  await h.shown(this, form, { message: 'The invite dialog did not open.', found: async () => h.headings(this) }, 'step');
  await h.chooseOption(page, form.getByRole('textbox', { name: 'Search', exact: true }), user.display, {
    world: this, name: 'Search', type: user.id, expect: user.id, listbox: form,
    hint: `the homeserver finds the account by its chat address ${user.id}; check worldParameters.chat.serverName and the account's "name".`,
  });
  await h.press(this, form, 'Invite');
  // A first invite of an account asks once more ("Invite new contacts to this chat?").
  const again = h.dialog(this).filter({ has: page.getByRole('heading', { name: /^Invite new contacts/ }) });
  await h.ifShown(again, h.waitBudget(this, 'lookup'), (box) => h.press(this, box, 'Invite'));
  await h.gone(this, form.or(again), {
    message: `The invite of "${handle}" did not go out: a dialog is still open.`,
    found: async () => `it says ${h.quoted(await h.visibleTexts(h.dialog(this).locator('[role="alert"], p')))}`,
  }, 'page');
});

/**
 * The room list shows an invite to a room (or does not: "not"), under its "Invites" section.
 *
 * Example #1: Then the room list should show an invite to the room "Weekly sync"
 * Example #2: Then the room list should not show an invite to the room "Weekly sync"
 * Example #3: And the room list should show an invite to the room "Team news"
 * Example #4: Then room list should show an invite to the room "Support"
 * Example #5: Then the room list should not show an invite to the room "Team news"
 */
Then(/^(?:the )*room list should( not)* show an invite to the room "([^"]*)"$/, async function (negate, name) {
  await h.closeNotices(this);
  const list = h.roomList(this);
  await h.shown(this, list, { message: 'There is no room list on this page: nobody is signed in.', found: async () => h.headings(this), hint: 'sign in first: Given I am logged in as "bob"' }, 'page');
  const entry = h.roomEntry(this, name, true);
  if (negate) {
    await h.gone(this, entry, { message: `The room list shows an invite to the room "${name}".`, hint: `answer it first: When I decline the invite to the room "${name}"` });
    return;
  }
  await h.openSections(this);
  await h.shown(this, entry, {
    message: `The room list shows no invite to the room "${name}".`,
    found: async () => `the rooms ${h.quoted(await h.roomNames(this))}`,
    hint: 'invite the account first, signed in as another one: When I invite "bob" to the room',
  }, 'step');
});

/**
 * Accept or decline an invite to a room: the invite is opened from the room list and its question ("Do you want to
 * join …?") answered. Accepted, the room opens; declined, the invite leaves the room list.
 *
 * Example #1: When I accept the invite to the room "Weekly sync"
 * Example #2: When I decline the invite to the room "Weekly sync"
 * Example #3: And we accept the invite to the room "Team news"
 * Example #4: When accept the invite to the room "Support"
 * Example #5: Then I decline the invite to the room "Team news"
 */
When(/^(?:I |we )*(accept|decline) the invite to the room "([^"]*)"$/, async function (answer, name) {
  const page = this.page;
  await h.openRoom(this, name, true);
  const question = page.getByRole('heading', { name: `Do you want to join ${name}?`, exact: true });
  await h.shown(this, question, { message: `The invite to the room "${name}" did not open its question.`, found: async () => h.headings(this) }, 'step');
  const panel = page.getByRole('complementary').filter({ has: question }).or(page.getByRole('main').filter({ has: question }));
  await h.press(this, panel, answer === 'accept' ? 'Accept' : 'Decline');
  if (answer === 'accept') {
    await h.inRoom(this, name);
    return;
  }
  await h.gone(this, h.roomEntry(this, name, true), { message: `The invite to the room "${name}" is still in the room list after it was declined.` }, 'page');
});

/**
 * The member list of the room open now ("People") shows a person by display name (or does not: "not"); an invited
 * person shows too.
 *
 * Example #1: Then the member list should show "Bob"
 * Example #2: Then the member list should not show "Bob"
 * Example #3: And the member list should show "Alice"
 * Example #4: Then member list should show "Bob"
 * Example #5: Then the member list should not show "Carol"
 */
Then(/^(?:the )*member list should( not)* show "([^"]*)"$/, async function (negate, name) {
  const members = await h.memberList(this);
  const person = members.getByRole('option', { name, exact: true });
  if (negate) {
    await h.gone(this, person, { message: `The member list shows "${name}".` });
    return;
  }
  await h.shown(this, person, {
    message: `The member list shows no "${name}".`,
    found: async () => `the members ${h.quoted(await h.visibleTexts(members.getByRole('option')))}`,
    hint: 'use the display name as the list shows it; invite the person first: When I invite "bob" to the room',
  }, 'step');
});
