/**
 * @file The helpers of the chat steps: no step is defined here.
 *
 * Every wait takes its length from webship-js's waitBudget (worldParameters.timeouts, or the WEBSHIP_WAIT_* variables),
 * or from this pack's own settings (worldParameters.chat); every fill and press goes through webship-js's own helpers
 * (fillLocator, typeLocator, chooseOption, clickLocator, setChecked, ifShown); every failure goes through failure(), so
 * it says what was looked for, what is there, the page and the next step to try.
 *
 * The app names what a person reads: the "Room list" navigation lists "Open room <name>" entries; the header (banner)
 * of a room shows its name as the first heading; the composer is the "Send a message…" box of the "Message composer"
 * region; dialogs are named ("Create a private room", "Invite to <room>", "Room Settings - <room>"). The few hooks of
 * tests/selectors/chat.json (named selectors a project may set to its own) mark the parts that have no name: the
 * sign-in error, the notices at the foot of the room list, and a message of the timeline.
 */
const path = require('path');
const fs = require('fs');
const {
  waitBudget, eventually, clickLocator, fillLocator, typeLocator, chooseOption, setChecked, ifShown, oneVisible,
  failure, isTimeout, excerpt, gotoUrl, resolveUrl, resolveUser, smartSettle,
} = require('webship-js/tests/step-definitions/webship');

/** The selector preset of this pack: names a project may set to its own selectors in worldParameters.selectors.css. */
const PRESET = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'selectors', 'chat.json'), 'utf8'));

/**
 * Adds the preset's names the project has not set itself (the project's own selectors win).
 *
 * @param {object} world - The cucumber World.
 */
function mergeSelectorPreset(world) {
  world.__selectorsCss = world.__selectorsCss || {};
  world.__selectorsXpath = world.__selectorsXpath || {};
  for (const [name, selector] of Object.entries(PRESET.css)) {
    if (!(name in world.__selectorsCss) && !(name in world.__selectorsXpath)) world.__selectorsCss[name] = selector;
  }
}

/** A named selector of the registry, or the preset's. */
function sel(world, name) {
  const css = world && world.__selectorsCss && world.__selectorsCss[name];
  return (typeof css === 'string' && css.trim()) ? css : PRESET.css[name];
}

/** The settings of this pack (worldParameters.chat). */
function settings(world) {
  return (world.parameters && world.parameters.chat) || {};
}

/**
 * How long a step looks for something that shows only sometimes (a notice at the foot of the room list, a second
 * confirmation), in ms: CHAT_NOTICE_WAIT, then worldParameters.chat.noticeWait (the pack's cucumber.js sets it), then
 * webship-js's lookup length (waitBudget(world, 'lookup')). No literal.
 *
 * @param {object} world - The cucumber World.
 * @returns {number}
 */
function noticeWait(world) {
  const fromEnv = Number(process.env.CHAT_NOTICE_WAIT);
  const fromConfig = Number(settings(world).noticeWait);
  return fromEnv > 0 ? fromEnv : (fromConfig > 0 ? fromConfig : waitBudget(world, 'lookup'));
}

/**
 * Whether a part that shows only sometimes (a notice, a closed section, an open dialog or list) is there: the page is
 * let settle first (webship-js's smartSettle, within noticeWait), then it is looked at once. A part that is not there
 * once the page has settled is not there, so a step does not wait out noticeWait for each part that is missing.
 *
 * @param {object} world - The cucumber World.
 * @param {import('playwright').Locator} locator - The part.
 * @returns {Promise<boolean>}
 */
async function shownNow(world, locator) {
  await smartSettle(world.page, noticeWait(world));
  return (await locator.filter({ visible: true }).count()) > 0;
}

/** The homeserver's name: worldParameters.chat.serverName, or the host of launchUrl. */
function serverName(world) {
  return settings(world).serverName || new URL(world.parameters.launchUrl).host;
}

/** The account of the users registry, with its chat address (@name:server) and display name. */
function account(world, handle) {
  const user = resolveUser(world, handle);
  const id = `@${user.username}:${serverName(world)}`;
  return Object.assign(user, { id, display: String(user.name || user.username) });
}

/** The default hint of a failure. */
const DEFAULT_HINT = 'open the page in a browser as the same account: it may need a step before this one.';

/** Escapes a text for a regular expression. */
function escape(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Quotes a list of texts for a message: at most eight of them, then how many more (a Found line with many quotes slows
 * cucumber-js's reading of the failure: webship/webship-js#800).
 */
function quoted(list) {
  if (!list.length) return 'none';
  const shown = list.slice(0, 8).map((t) => `"${excerpt(t, 60)}"`).join(', ');
  return list.length > 8 ? `${shown} and ${list.length - 8} more` : shown;
}

/** The texts of the visible matches of a locator, white space collapsed, each once. */
async function visibleTexts(locator) {
  const texts = await locator.evaluateAll((els) => els
    .filter((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden')
    .map((e) => (e.getAttribute('aria-label') || e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean));
  return [...new Set(texts)];
}

/** The headings of the page, for a message. */
async function headings(world) {
  return `the headings ${quoted(await visibleTexts(world.page.getByRole('heading')))}`;
}

/** Opens a page of the app ("#/login") and lets it settle. */
async function openPage(world, route) {
  await gotoUrl(world.page, resolveUrl(world.parameters.launchUrl, `/${String(route).replace(/^\/+/, '')}`));
  await world.smartSettle();
}

/**
 * Waits for a locator to show, or fails with a message of the step's own.
 *
 * @param {object} world - The cucumber World.
 * @param {import('playwright').Locator} locator - What must show.
 * @param {object} miss - { message, found (a function returning the text), hint }.
 * @param {string} [kind] - The wait length: 'lookup' (default), 'step' or 'page'.
 */
async function shown(world, locator, miss, kind = 'lookup') {
  try {
    await locator.filter({ visible: true }).first().waitFor({ state: 'visible', timeout: waitBudget(world, kind) });
  } catch (e) {
    if (!isTimeout(e)) throw e;
    throw failure(world.page, miss.message, { found: miss.found ? await miss.found() : undefined, hint: miss.hint || DEFAULT_HINT });
  }
}

/** Waits for a locator to be gone (detached or hidden), or fails with a message of the step's own. */
async function gone(world, locator, miss, kind = 'step') {
  try {
    await locator.first().waitFor({ state: 'hidden', timeout: waitBudget(world, kind) });
  } catch (e) {
    if (!isTimeout(e)) throw e;
    throw failure(world.page, miss.message, { found: miss.found ? await miss.found() : undefined, hint: miss.hint || DEFAULT_HINT });
  }
}

/**
 * Closes what the app lays over the page for a moment, as a person does: the notices at the foot of the room list
 * ("Back up your chats": "Not now"; a browser or notifications notice: "Dismiss") and the "Introducing Sections" tip.
 * The page is let settle, then looked at once (shownNow): they show only sometimes; a page holds at most a few.
 *
 * @param {object} world - The cucumber World.
 */
async function closeNotices(world) {
  const page = world.page;
  const notice = page.locator(sel(world, 'chat notices'))
    .getByRole('button', { name: /^(Not now|Dismiss|Later|OK)$/ })
    .or(page.getByRole('dialog', { name: 'Introducing Sections' }).getByRole('button', { name: 'Ok', exact: true }));
  for (let shownNotices = 0; shownNotices < 4; shownNotices += 1) {
    if (!(await shownNow(world, notice))) return;
    await clickLocator(page, notice.filter({ visible: true }).first(), 'the button that closes a notice', { world });
  }
}

/**
 * Presses a button of a scope by its name, whole, or fails listing the buttons the scope offers.
 *
 * @param {object} world - The cucumber World.
 * @param {import('playwright').Locator|import('playwright').Page} scope - Where the button is.
 * @param {string} name - Its name.
 * @param {string} [hint] - The hint of a failure.
 */
async function press(world, scope, name, hint) {
  const target = scope.getByRole('button', { name, exact: true }).or(scope.getByRole('menuitem', { name, exact: true }));
  await shown(world, target, {
    message: `There is no button "${name}" here.`,
    found: async () => `the buttons ${quoted((await visibleTexts(scope.getByRole('button'))).filter((t) => t.length < 50))}`,
    hint: hint || 'name a button as the page shows it, letter case included.',
  }, 'step');
  await clickLocator(world.page, target, name, { world, hint });
}

// ---------------------------------------------------------------------------
// The session
// ---------------------------------------------------------------------------

/** The "User menu" button of an open session. */
function userMenu(world) {
  return world.page.getByRole('navigation', { name: 'Spaces' }).getByRole('button', { name: 'User menu', exact: true });
}

/**
 * Who is signed in: the chat address the "User menu" button's picture names ("@alice:server"), or null when the page
 * shows the sign-in or welcome page, once the page has drawn either.
 *
 * @param {object} world - The cucumber World.
 * @returns {Promise<string|null>}
 */
async function signedInAs(world) {
  const menu = userMenu(world);
  const out = world.page.getByRole('button', { name: 'Sign in', exact: true }).or(world.page.getByRole('link', { name: 'Sign in', exact: true }));
  try {
    await menu.or(out).first().waitFor({ state: 'visible', timeout: waitBudget(world, 'page') });
  } catch (e) {
    if (!isTimeout(e)) throw e;
    return null;
  }
  if (!(await menu.count())) return null;
  const names = await menu.first().getByRole('img').evaluateAll((els) => els
    .map((e) => e.getAttribute('aria-label') || e.getAttribute('title') || e.getAttribute('alt') || '').filter(Boolean));
  return names[0] || '';
}

/** What the sign-in form says in its error, or "". */
async function loginError(world) {
  return (await visibleTexts(world.page.locator(sel(world, 'chat login error')))).join(' ');
}

// ---------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------

/** The "Room list" navigation. */
function roomList(world) {
  return world.page.getByRole('navigation', { name: 'Room list' });
}

/**
 * The entry of a room in the room list: "Open room <name>", or "Open room <name> invitation." for an invite.
 *
 * @param {object} world - The cucumber World.
 * @param {string} name - The room's name.
 * @param {boolean} [invite] - An invite only (true), a joined room only (false), or either (undefined).
 */
function roomEntry(world, name, invite) {
  // A joined room's entry may say more after its name ("… with 1 unread message.").
  const joined = '(?: with [^.]*\\.)?';
  const tail = invite === true ? ' invitation\\.' : invite === false ? joined : `(?: invitation\\.|${joined})`;
  const pattern = new RegExp(`^Open room ${escape(name)}${tail}$`);
  const list = roomList(world);
  return list.getByRole('option', { name: pattern }).or(list.getByRole('button', { name: pattern }));
}

/** The names of the rooms the room list shows, for a message. */
async function roomNames(world) {
  const names = await visibleTexts(roomList(world).getByRole('option').or(roomList(world).getByRole('button')));
  return names.filter((n) => /^Open room /.test(n))
    .map((n) => n.replace(/^Open room /, '').replace(/ with [^.]*\.$/, '').replace(/ invitation\.$/, ' (invite)'));
}

/** Opens the sections of the room list that are closed ("Toggle Invites section"), so every room shows. */
async function openSections(world) {
  const closedSection = roomList(world).locator('[aria-expanded="false"][aria-label^="Toggle "]');
  for (let opened = 0; opened < 6; opened += 1) {
    if (!(await shownNow(world, closedSection))) return;
    await clickLocator(world.page, closedSection.filter({ visible: true }).first(), 'a closed section of the room list', { world });
  }
}

/** The header of the room open now. */
function roomHeader(world) {
  return world.page.getByRole('banner').filter({ has: world.page.getByRole('button', { name: 'Open room settings', exact: true }) });
}

/**
 * Waits for the room open now to be the named one: its header names it.
 *
 * @param {object} world - The cucumber World.
 * @param {string} name - The room's name.
 */
async function inRoom(world, name) {
  await shown(world, roomHeader(world).getByRole('heading', { level: 1, name, exact: true }), {
    message: `The room "${name}" is not open.`,
    found: async () => {
      const open = await visibleTexts(roomHeader(world).getByRole('heading', { level: 1 }));
      return open.length ? `the room ${quoted(open)} is open` : `no room is open; ${await headings(world)}`;
    },
    hint: `open it first: When I open the room "${name}"`,
  }, 'page');
  await world.smartSettle();
}

/**
 * Opens a room (or an invite) from the room list.
 *
 * @param {object} world - The cucumber World.
 * @param {string} name - The room's name.
 * @param {boolean} [invite] - An invite only (true), a joined room only (false), or either (undefined).
 */
async function openRoom(world, name, invite) {
  await closeNotices(world);
  await openSections(world);
  const entry = roomEntry(world, name, invite);
  await shown(world, entry, {
    message: `The room list shows no ${invite ? 'invite to the room' : 'room'} "${name}".`,
    found: async () => `the rooms ${quoted(await roomNames(world))}`,
    hint: invite ? 'the invite comes from another account: When I invite "bob" to the room' : `make it first: When I create the room "${name}"`,
  }, 'step');
  await clickLocator(world.page, entry, `Open room ${name}`, { world });
  await world.smartSettle();
}

/** The open dialog by its name (a name or a regular expression), or any open dialog. */
function dialog(world, name) {
  const all = name === undefined ? world.page.getByRole('dialog') : world.page.getByRole('dialog', { name });
  return all.filter({ visible: true });
}

/** The room settings dialog open now ("Room Settings - <room>"). */
function settingsDialog(world) {
  return dialog(world, /^Room Settings - /);
}

/**
 * Opens the room settings of the room open now (the header's "Open room settings" button), unless they are open.
 *
 * @param {object} world - The cucumber World.
 */
async function openSettings(world) {
  if (await shownNow(world, settingsDialog(world))) return;
  await closeNotices(world);
  const button = roomHeader(world).getByRole('button', { name: 'Open room settings', exact: true });
  await shown(world, button, {
    message: 'No room is open, so there are no room settings to open.',
    found: async () => headings(world),
    hint: 'open a room first: When I open the room "Weekly sync"',
  }, 'page');
  await clickLocator(world.page, button, 'Open room settings', { world });
  await shown(world, settingsDialog(world), { message: 'The room settings did not open.', found: async () => headings(world) }, 'step');
}

/**
 * The member list of the room open now ("People" in the header opens it), opened unless it shows.
 *
 * @param {object} world - The cucumber World.
 * @returns {Promise<import('playwright').Locator>} The "Member list" list box.
 */
async function memberList(world) {
  const list = world.page.getByRole('listbox', { name: 'Member list' });
  if (await shownNow(world, list)) return list;
  await closeNotices(world);
  const people = roomHeader(world).getByRole('button', { name: /^People/ });
  await shown(world, people, {
    message: 'No room is open, so there is no member list.',
    found: async () => headings(world),
    hint: 'open a room first: When I open the room "Weekly sync"',
  }, 'page');
  await clickLocator(world.page, people, 'People', { world });
  await shown(world, list, { message: 'The member list did not open.', found: async () => headings(world) }, 'step');
  return list;
}

/** The messages of the timeline of the room open now. */
function timelineMessages(world) {
  return world.page.getByRole('main').locator(sel(world, 'chat timeline message'));
}

/** The texts of the last messages of the timeline, for a message. */
async function lastMessages(world) {
  const texts = await visibleTexts(timelineMessages(world));
  return texts.slice(-6);
}

module.exports = {
  // webship-js
  waitBudget, eventually, clickLocator, fillLocator, typeLocator, chooseOption, setChecked, ifShown, oneVisible,
  failure, isTimeout, excerpt, resolveUser,
  // this pack
  PRESET, mergeSelectorPreset, sel, settings, noticeWait, shownNow, serverName, account, escape, quoted, visibleTexts, headings,
  openPage, shown, gone, closeNotices, press, userMenu, signedInAs, loginError, roomList, roomEntry, roomNames,
  openSections, roomHeader, inRoom, openRoom, dialog, settingsDialog, openSettings, memberList, timelineMessages,
  lastMessages,
};
