/**
 * @file Rooms: creating one, the room list, opening a room, the room open now, and leaving a room.
 */
const { When, Then } = require('@cucumber/cucumber');
const h = require('./chat-helpers');

/**
 * Create a private room from the room list's "New" menu ("New room"), with a name, a topic when given, and end-to-end
 * encryption off when the scenario says "without encryption" (a room whose messages an account reads again from a new
 * device). The room opens: its header names it.
 *
 * Example #1: When I create the room "Weekly sync"
 * Example #2: When I create the room "Weekly sync" with the topic "Plans for the week"
 * Example #3: When I create the room "Team news" without encryption
 * Example #4: And we create the room "Team news" with the topic "What is new" without encryption
 * Example #5: Given I create the room "Support"
 */
When(/^(?:I |we )*create the room "([^"]*)"(?: with the topic "([^"]*)")?( without encryption)?$/, async function (name, topic, plain) {
  const page = this.page;
  await h.closeNotices(this);
  const list = h.roomList(this);
  await h.shown(this, list, { message: 'There is no room list on this page: nobody is signed in.', found: async () => h.headings(this), hint: 'sign in first: Given I am logged in as "alice"' }, 'page');
  await h.press(this, list, 'New');
  await h.press(this, page.getByRole('menu'), 'New room');
  const form = h.dialog(this, 'Create a private room');
  await h.shown(this, form, { message: 'The dialog to create a room did not open.', found: async () => h.headings(this) }, 'step');
  await h.fillLocator(page, form.getByRole('textbox', { name: 'Name', exact: true }), name, 'Name');
  if (topic) await h.fillLocator(page, form.getByRole('textbox', { name: 'Topic (optional)', exact: true }), topic, 'Topic (optional)');
  if (plain) await h.setChecked(form.getByRole('switch', { name: 'Enable end-to-end encryption' }), false, { timeout: h.waitBudget(this, 'lookup') });
  await h.press(this, form, 'Create room');
  await h.gone(this, form, { message: `The room "${name}" was not created: its dialog is still open.`, found: async () => `it says ${h.quoted(await h.visibleTexts(form.locator('[role="alert"], .mx_Field_tooltip, .mx_ErrorMessage')))}` }, 'page');
  await h.inRoom(this, name);
});

/**
 * Open a room from the room list (sections closed in the list are opened first). An invite opens its question
 * ("Do you want to join …?").
 *
 * Example #1: When I open the room "Weekly sync"
 * Example #2: And we open the room "Team news"
 * Example #3: When open the room "Weekly sync"
 * Example #4: Given I open the room "Support"
 * Example #5: Then I open the room "Team news"
 */
When(/^(?:I |we )*open the room "([^"]*)"$/, async function (name) {
  await h.openRoom(this, name);
});

/**
 * The room list shows a room the account is in (or does not: "not"). An invite is not a room the account is in.
 *
 * Example #1: Then the room list should show the room "Weekly sync"
 * Example #2: Then the room list should not show the room "Weekly sync"
 * Example #3: And the room list should show the room "Team news"
 * Example #4: Then room list should not show the room "Support"
 * Example #5: Then the room list should show the room "Support"
 */
Then(/^(?:the )*room list should( not)* show the room "([^"]*)"$/, async function (negate, name) {
  await h.closeNotices(this);
  const list = h.roomList(this);
  await h.shown(this, list, { message: 'There is no room list on this page: nobody is signed in.', found: async () => h.headings(this), hint: 'sign in first: Given I am logged in as "alice"' }, 'page');
  const entry = h.roomEntry(this, name, false);
  if (negate) {
    await h.gone(this, entry, { message: `The room list still shows the room "${name}".`, hint: `leave it first: When I leave the room "${name}"` });
    return;
  }
  await h.openSections(this);
  await h.shown(this, entry, {
    message: `The room list shows no room "${name}".`,
    found: async () => `the rooms ${h.quoted(await h.roomNames(this))}`,
    hint: `make it first: When I create the room "${name}"`,
  }, 'step');
});

/**
 * The room open now is the named one (its header names it), or is not ("not").
 *
 * Example #1: Then I should be in the room "Weekly sync"
 * Example #2: Then I should not be in the room "Weekly sync"
 * Example #3: And we should be in the room "Team news"
 * Example #4: Then should be in the room "Support"
 * Example #5: Then I should not be in the room "Support"
 */
Then(/^(?:I |we )*should( not)* be in the room "([^"]*)"$/, async function (negate, name) {
  if (!negate) {
    await h.inRoom(this, name);
    return;
  }
  await h.gone(this, h.roomHeader(this).getByRole('heading', { level: 1, name, exact: true }), {
    message: `The room "${name}" is open.`,
    hint: 'open another room or leave this one: When I leave the room "…"',
  });
});

/**
 * Leave a room through its settings ("Leave room", then "Leave" in the question that follows). The room is opened from
 * the room list first unless it is open; afterwards the room list no longer shows it.
 *
 * Example #1: When I leave the room "Weekly sync"
 * Example #2: And we leave the room "Team news"
 * Example #3: When leave the room "Support"
 * Example #4: Then I leave the room "Weekly sync"
 * Example #5: Given I leave the room "Team news"
 */
When(/^(?:I |we )*leave the room "([^"]*)"$/, async function (name) {
  const page = this.page;
  const here = h.roomHeader(this).getByRole('heading', { level: 1, name, exact: true });
  if (!(await h.ifShown(here, h.noticeWait(this)))) await h.openRoom(this, name, false);
  await h.inRoom(this, name);
  await h.openSettings(this);
  await h.press(this, h.settingsDialog(this), 'Leave room');
  const question = h.dialog(this).filter({ has: page.getByRole('heading', { name: /^Leave / }) });
  await h.shown(this, question, { message: `The app did not ask to confirm leaving the room "${name}".`, found: async () => h.headings(this) }, 'step');
  await h.press(this, question, 'Leave');
  await h.gone(this, h.roomEntry(this, name, false), { message: `The room list still shows the room "${name}" after leaving it.`, found: async () => `the rooms ${h.quoted(await h.roomNames(this))}` }, 'page');
});
