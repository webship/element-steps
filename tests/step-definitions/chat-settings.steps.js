/**
 * @file The room settings: opening them, a tab of them, the room's name and topic, its access, and closing them.
 */
const { When, Then } = require('@cucumber/cucumber');
const h = require('./chat-helpers');

/** The field of the General tab of the room settings for "name" or "topic". */
const FIELDS = { name: 'Room Name', topic: 'Room Topic' };

/**
 * Open the settings of the room open now (the header's "Open room settings"); they open on their "General" tab.
 *
 * Example #1: When I open the room settings
 * Example #2: And we open the room settings
 * Example #3: When open the room settings
 * Example #4: Given I open the room settings
 * Example #5: Then I open the room settings
 */
When(/^(?:I |we )*open the room settings$/, async function () {
  await h.openSettings(this);
});

/**
 * Open a tab of the room settings by its name ("General", "Security & Privacy", "Roles & Permissions",
 * "Notifications", "Advanced"); the settings are opened first unless they are open.
 *
 * Example #1: When I open the "Security & Privacy" tab of the room settings
 * Example #2: When I open the "General" tab of the room settings
 * Example #3: And we open the "Roles & Permissions" tab of the room settings
 * Example #4: When open the "Notifications" tab of the room settings
 * Example #5: Given I open the "Advanced" tab of the room settings
 */
When(/^(?:I |we )*open the "([^"]*)" tab of the room settings$/, async function (name) {
  await h.openSettings(this);
  const box = h.settingsDialog(this);
  const tab = box.getByRole('tab', { name, exact: true });
  await h.shown(this, tab, {
    message: `The room settings have no tab "${name}".`,
    found: async () => `the tabs ${h.quoted(await h.visibleTexts(box.getByRole('tab')))}`,
    hint: 'name a tab as the settings show it, letter case included.',
  });
  await h.clickLocator(this.page, tab, name, { world: this });
  await h.shown(this, box.getByRole('heading', { level: 2, name, exact: true }), { message: `The "${name}" tab of the room settings did not open.` }, 'step');
});

/**
 * Change the room's name or topic in the "General" tab of the room settings and save it: the field is filled, "Save"
 * pressed, and the step waits until "Save" turns off again (the change is saved).
 *
 * Example #1: When I set the room topic to "Plans and notes"
 * Example #2: When I set the room name to "Weekly sync (renamed)"
 * Example #3: And we set the room topic to "Agenda"
 * Example #4: When set the room name to "Team news"
 * Example #5: Given I set the room topic to ""
 */
When(/^(?:I |we )*set the room (name|topic) to "([^"]*)"$/, async function (field, value) {
  const page = this.page;
  await h.openSettings(this);
  const box = h.settingsDialog(this);
  const general = box.getByRole('tab', { name: 'General', exact: true });
  if ((await general.getAttribute('aria-selected')) !== 'true') await h.clickLocator(page, general, 'General', { world: this });
  await h.fillLocator(page, box.getByRole('textbox', { name: FIELDS[field], exact: true }), value, FIELDS[field]);
  const save = box.getByRole('button', { name: 'Save', exact: true });
  await h.clickLocator(page, save, 'Save', { world: this, hint: 'the button turns on once the value differs from the saved one.' });
  try {
    await save.and(page.locator('[aria-disabled="true"], :disabled')).waitFor({ state: 'visible', timeout: h.waitBudget(this, 'step') });
  } catch (e) {
    if (!h.isTimeout(e)) throw e;
    throw h.failure(page, `The room ${field} "${value}" was not saved: "Save" is still on.`, {
      found: `the dialog says ${h.quoted(await h.visibleTexts(box.locator('[role="alert"]')))}`,
      hint: 'the account may lack the power to change it: check the "Roles & Permissions" tab.',
    });
  }
});

/**
 * The "General" tab of the room settings shows the room's name or topic (or does not: "not"); the settings are opened
 * first unless they are open.
 *
 * Example #1: Then the room settings should show the topic "Plans and notes"
 * Example #2: Then the room settings should show the name "Weekly sync"
 * Example #3: And the room settings should not show the topic "Plans for the week"
 * Example #4: Then room settings should show the name "Team news"
 * Example #5: Then the room settings should not show the name "Old name"
 */
Then(/^(?:the )*room settings should( not)* show the (name|topic) "([^"]*)"$/, async function (negate, field, value) {
  const page = this.page;
  await h.openSettings(this);
  const box = h.settingsDialog(this);
  const general = box.getByRole('tab', { name: 'General', exact: true });
  if ((await general.getAttribute('aria-selected')) !== 'true') await h.clickLocator(page, general, 'General', { world: this });
  const input = box.getByRole('textbox', { name: FIELDS[field], exact: true });
  await h.shown(this, input, { message: `The room settings show no "${FIELDS[field]}" field.` });
  await h.eventually(this, () => input.inputValue(), (held) => (held === value) !== Boolean(negate), {
    message: negate ? `The room settings show the ${field} "${value}".` : `The room settings do not show the ${field} "${value}".`,
    found: (held) => `the ${field} is "${h.excerpt(held, 80)}"`,
    hint: `set it first: When I set the room ${field} to "${value}"`,
  });
});

/**
 * The "Security & Privacy" tab of the room settings has the access given chosen ("Invite only", "Space members",
 * "Anyone"), or has not ("not"); the tab is opened first.
 *
 * Example #1: Then the room access should be "Invite only"
 * Example #2: Then the room access should not be "Anyone"
 * Example #3: And the room access should be "Invite only"
 * Example #4: Then room access should not be "Space members"
 * Example #5: Then the room access should be "Anyone"
 */
Then(/^(?:the )*room access should( not)* be "([^"]*)"$/, async function (negate, access) {
  const page = this.page;
  await h.openSettings(this);
  const box = h.settingsDialog(this);
  const tab = box.getByRole('tab', { name: 'Security & Privacy', exact: true });
  if ((await tab.getAttribute('aria-selected')) !== 'true') await h.clickLocator(page, tab, 'Security & Privacy', { world: this });
  const access_ = box.getByRole('radiogroup').or(box.getByRole('group', { name: /^Access/ })).getByRole('radio', { name: access, exact: true });
  // The radios are drawn over by their labels: they are looked for in the page, shown or not.
  try {
    await access_.first().waitFor({ state: 'attached', timeout: h.waitBudget(this, 'step') });
  } catch (e) {
    if (!h.isTimeout(e)) throw e;
    const offered = await box.getByRole('radio').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') || (el.labels && el.labels[0] ? el.labels[0].textContent : el.value) || '').map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean));
    throw h.failure(page, `The room settings offer no access "${access}".`, {
      found: `the choices ${h.quoted(offered)}`,
      hint: 'name the access as the "Security & Privacy" tab shows it.',
    });
  }
  await h.eventually(this, () => access_.isChecked(), (checked) => checked !== Boolean(negate), {
    message: negate ? `The room access is "${access}".` : `The room access is not "${access}".`,
    found: (checked) => `"${access}" is ${checked ? 'chosen' : 'not chosen'}`,
  });
});

/**
 * Close the room settings ("Close dialog"); the room shows again.
 *
 * Example #1: When I close the room settings
 * Example #2: And we close the room settings
 * Example #3: When close the room settings
 * Example #4: Then I close the room settings
 * Example #5: Given I close the room settings
 */
When(/^(?:I |we )*close the room settings$/, async function () {
  const box = h.settingsDialog(this);
  await h.shown(this, box, { message: 'The room settings are not open.', hint: 'open them first: When I open the room settings' });
  await h.press(this, box, 'Close dialog');
  await h.gone(this, box, { message: 'The room settings did not close.' });
});
