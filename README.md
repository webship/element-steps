<p align="center"><img src="https://raw.githubusercontent.com/webship/element-steps/2.0.x/assets/logo.svg" alt="Element logo" width="120"></p>

# element-steps

[![Test](https://github.com/webship/element-steps/actions/workflows/test.yml/badge.svg)](https://github.com/webship/element-steps/actions/workflows/test.yml)

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/element-steps) · [GitHub](https://github.com/webship/element-steps) · [Issues](https://github.com/webship/element-steps/issues) · [Changelog](https://github.com/webship/element-steps/blob/2.0.x/CHANGELOG.md) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

Cucumber step definitions for testing the Element web chat app (1.12) on a Matrix homeserver (Synapse 1.167), with
[webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser automation harness built on Playwright and
Cucumber-js. The pack covers what a person does in the chat app:

- **the session**: signing in (a new device of an account that signed in before has its identity confirmed by a reset
  with the password, as the app asks), a refused sign-in, who is signed in, signing out;
- **rooms**: creating a room (a topic, encryption off when asked), the room list, opening a room, the room open now,
  leaving a room;
- **messages**: sending one, and the messages the timeline shows;
- **invites and members**: inviting a second account, the invites an account has, accepting or declining one, the
  member list;
- **the room settings**: their tabs, the name and the topic, who may join.

Each step waits for what a person waits for (the room's header, the message in the timeline, "Save" turning off
again, a dialog closing), through webship-js's own helpers. No step waits on the clock.

No step phrase names the system: a scenario reads `When I create the room "Weekly sync"` and
`Then the timeline should show the message "Hello"`.

## Licence of the system, and what is tested

The web chat app and the homeserver are open source under the AGPL-3.0. The pack tests their **official open-source
images** (`ghcr.io/element-hq/element-web:v1.12.38`, `ghcr.io/element-hq/synapse:v1.167.1`) on a **local homeserver
only**: no federation with any other server, no registration (the build makes the accounts), no stats report, no
metrics, no telemetry, no integration manager, no calls. No licence key, account of a hosted service or vendor service
is used. The pack holds none of their code; it drives the web app in a browser.

CI builds the pack's test site with [DDEV](https://ddev.com) on the runner, runs the whole suite against it twice on
every push and pull request (Node.js 24 and 26), checks after each run that the accounts are in the rooms they were in
before (and that no invite is left open), then runs the assertions that must fail. See [The test site](#the-test-site)
and [`.github/workflows/test.yml`](.github/workflows/test.yml).

## Signing in first

| Step | What it does |
| --- | --- |
| `Given I am logged in as "alice"` / `When I log in as "bob"` | Signs in, in a new browser session, as an account of `worldParameters.users`; proves it from the user menu |
| `When I log out` | Signs out and waits for the welcome or sign-in page |

```gherkin
Feature: Rooms and messages
  Scenario: A new room takes a message and is left again
    Given I am logged in as "alice"
    When I create the room "Weekly sync" with the topic "Plans for the week"
    And I send the message "Hello from Alice"
    Then the timeline should show the message "Hello from Alice"
    When I leave the room "Weekly sync"
    Then the room list should not show the room "Weekly sync"
```

## From nothing to a green run

What the machine needs: Docker, [DDEV](https://ddev.com), git, and Node.js 24 or later with npm. The site runs in one
DDEV project of three containers (nginx, the homeserver, the web app), each capped at 1 GB; about 300 MB in use.

**1. The site.** Either way makes the same site: the web app 1.12.38 and the homeserver 1.167.1 with the accounts
`alice` (Alice) and `bob` (Bob), see [The test site](#the-test-site).

The pack's own build script (the one CI runs) makes it in a DDEV project:

```bash
git clone https://github.com/webship/element-steps.git
SITE_DIR="$PWD/element-site" element-steps/.github/scripts/build-ddev-site.sh
```

The site answers at `https://elementsteps.ddev.site` (the homeserver's name is that address too).

In the [Webship Workspace](https://github.com/webship/workspace) (container-based, DDEV by default), its plugin for this
chat app builds the same site in a sites folder and wires this pack into the testing setup of the site. A new workspace
has the `dev/` sites folder:

```bash
bash core/scripts/plugins.sh --require @webship.co/workspace-element --with-needs
bash core/scripts/plugins.sh --activate element --with-needs
bash core/scripts/plugins.sh --install element
bash dev/cmd-element-project.sh elementsite --install --add-users
bash dev/cmd-tools-testing.sh elementsite --run
```

That site answers at `https://elementsite.ddev.site`.

**2. A test project.**

```bash
mkdir chat-tests && cd chat-tests
npm init -y
npm install --save-dev webship-js @webship-js/element-steps
npx init-webship-js
```

**3. `cucumber.js`.** Add the pack's step definitions after webship-js's own, and give the world its parameters:

```javascript
requireModule: ['tsx/cjs'],
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/element-steps/tests/step-definitions/**/*.js',
],
tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail',
worldParameters: {
  launchUrl: process.env.LAUNCH_URL || 'https://elementsteps.ddev.site',
  // The accounts the build made; "name" is the display name the app shows.
  users: {
    alice: { username: 'alice', password: 'dD.123123ddd', name: 'Alice' },
    bob: { username: 'bob', password: 'dD.123123ddd', name: 'Bob' },
  },
  // The app logs errors of its own that are not faults of a step (a wrong password, its encryption setting up a new
  // device, its warning about the browser).
  javascript: { mode: 'warn', levels: ['error'], ignore: 'Failed to load resource|status of (401|403|404)|M_NOT_FOUND|crypto|Crypto|key backup|secret storage|unsupported|ToastStore|Permissions policy violation' },
  // The waits of the pack's steps, in milliseconds: an element about to be used, what a step waits to see after an
  // action, a page to load. WEBSHIP_WAIT_LOOKUP, WEBSHIP_WAIT_STEP and WEBSHIP_WAIT_PAGE win.
  timeouts: { lookup: 5000, step: 15000, page: 30000 },
  // serverName: the part after ":" of a chat address (default the host of launchUrl; CHAT_SERVER_NAME wins);
  // noticeWait: how long the page may take to settle before a part that shows only sometimes (a notice, a closed
  // section) is looked for, once, in ms (CHAT_NOTICE_WAIT wins; without it, webship-js's lookup length).
  chat: { noticeWait: 1500 },
  // … webship-js's own parameters (minWaitTime, screenshot …)
},
```

This repository's own [`cucumber.js`](cucumber.js) is a whole example. `WEBSHIP_USER_ALICE_PASSWORD` (and the like)
override a password without writing it in the file.

**4. A feature.** Copy one of the pack's features (they ship in
`node_modules/@webship-js/element-steps/tests/features/`) into your `tests/features/`, or write one.

**5. Run.** Set `LAUNCH_URL` to the site's address (the default is the build script's), and run:

```bash
LAUNCH_URL=https://elementsteps.ddev.site npx cucumber-js
LAUNCH_URL=https://elementsite.ddev.site npx cucumber-js   # the Workspace's site
npx cucumber-js tests/features/invites.feature             # one feature
```

## Install

```bash
npm install --save-dev webship-js @webship-js/element-steps
```

Then add its steps to `cucumber.js`, after those of webship-js, as in [From nothing to a green run](#from-nothing-to-a-green-run).

The pack shares no phrase with webship-js, and loads beside the visual comparison pack (`@webship-js/diffy-steps`).
Packs for other systems use some of the same session words (`I log in as "…"`, `I log out`, `I should be logged in`,
`the login should be refused with "…"`): a project that tests two systems loads each pack in a profile of its own.

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x), the
[`@webship.co/workspace-element`](https://github.com/webship/workspace-element) plugin builds the site and wires this
pack into its tests: see [its Install section](https://github.com/webship/workspace-element#install).

## Steps

Each step's JSDoc in [`tests/step-definitions/`](tests/step-definitions) gives five ways to write it and what it says
when it fails.

### The session

| Step | What it does |
| --- | --- |
| `Given I am logged in as "alice"` / `When I log in as "alice"` | Sign-in through the form in a new browser session; a new device's identity is reset with the password when the app asks; the notices of a new session are closed |
| `When I try to log in as "bob" with a wrong password` | Sends the form with a wrong password |
| `When I try to log in with the username "nobody" and the password "…"` | Sends the form with the values given |
| `Then the login should be refused with "Incorrect username and/or password."` | The form's error |
| `Then I should be logged in as "alice"` / `I should be logged in` / `I should not be logged in` | From the user menu, which names the chat address |
| `When I log out` | "Sign out", or "All settings" and "Remove this device" (anyway) |
| `When I close the notices` | "Not now" / "Dismiss" of the notices at the foot of the room list, and a tip's "Ok" |

### Rooms

| Step | What it does |
| --- | --- |
| `When I create the room "Weekly sync"` / `… with the topic "…"` / `… without encryption` | "New", "New room"; waits for the room's header |
| `When I open the room "Weekly sync"` | From the room list (closed sections opened) |
| `Then the room list should show the room "Weekly sync"` / `should not show` | A room the account is in |
| `Then I should be in the room "Weekly sync"` / `should not be in` | The room's header |
| `When I leave the room "Weekly sync"` | Settings, "Leave room", "Leave"; the room leaves the list |

### Messages

| Step | What it does |
| --- | --- |
| `When I send the message "Hello"` | Typed into "Send a message…", sent with Enter; waits for it in the timeline |
| `Then the timeline should show the message "Hello"` / `should not show` | A message of the room open now |

### Invites and members

| Step | What it does |
| --- | --- |
| `When I invite "bob" to the room` | The member list's "Invite", the account's chat address, its suggestion, "Invite" |
| `Then the room list should show an invite to the room "Team news"` / `should not show` | The "Invites" section |
| `When I accept the invite to the room "Team news"` / `When I decline …` | Answers "Do you want to join …?" |
| `Then the member list should show "Bob"` / `should not show` | The room's "People" list, invited people included |

### The room settings

| Step | What it does |
| --- | --- |
| `When I open the room settings` | The header's "Open room settings" |
| `When I open the "Security & Privacy" tab of the room settings` | A tab by its name |
| `When I set the room topic to "Agenda"` / `… name to "…"` | Fills the field of "General", "Save", waits for "Save" to turn off |
| `Then the room settings should show the topic "Agenda"` / `… name …` / `should not show` | The field of "General" |
| `Then the room access should be "Invite only"` / `should not be` | "Invite only", "Space members", "Anyone" |
| `When I close the room settings` | "Close dialog" |

## Rules of a suite

- **Accounts are configuration.** The build makes them; a suite never makes or removes one.
- **A suite leaves every room it makes,** and answers every invite it sends, so the accounts end in the rooms they
  started in. CI compares, before and after each run, each account's display name and rooms, and the open invites.
- **Each sign-in is a new device.** A message of an encrypted room sent before that device signed in does not show its
  text there: a scenario that reads a message as another account, or after signing in again, uses a room made
  `without encryption`.

## What the app does that a suite meets

- The second sign-in of an account asks to confirm its identity ("Confirm your digital identity"). With no other
  device and no recovery key, a person resets it with the password ("Can't confirm?", "Continue", the password); the
  sign-in steps do the same. Other accounts may then see that the identity was reset.
- Notices show at the foot of the room list for a new session ("Back up your chats", notifications, a browser notice)
  and cover its last entries; the pack's steps close them first.
- The user menu may have no "Sign out": signing out is "Remove this device" in "All settings", with a warning when the
  device holds the only keys of the account's encrypted chats.
- A first invite of an account asks once more ("Invite new contacts to this chat?").
- With an invite, the room list has sections ("Invites"), which may be closed; the room list's entries carry the
  unread count in their names.
- A room's timeline groups the changes of its state ("created and configured the room", a topic change) into
  summaries, so the pack reads messages, not those.

## The test site

The build script [`.github/scripts/build-ddev-site.sh`](.github/scripts/build-ddev-site.sh) makes the site in a DDEV
project of type `php` (nginx, no database container), Node.js 24, with two more services
([`site/ddev/docker-compose.chat.yaml`](site/ddev/docker-compose.chat.yaml)), each container capped at 1 GB:

1. `synapse`: the homeserver from its official image, the client API only on port 8008, SQLite, with
   [`site/ddev/homeserver.yaml`](site/ddev/homeserver.yaml): no federation, no registration, no stats report, no
   metrics, no URL previews, rate limits wide enough for a suite that signs in at each scenario. Its secrets and signing
   key are made once, `0600`, in the project folder;
2. `elementweb`: the web app from its official image with [`site/ddev/config.json`](site/ddev/config.json): this
   homeserver only, no guests, no registration, no telemetry, no integration manager, no calls;
3. nginx ([`site/ddev/nginx-site.conf`](site/ddev/nginx-site.conf)) sends `/_matrix/` to the homeserver, serves
   `/.well-known/matrix/client`, and sends the rest to the web app.

The accounts `alice` and `bob` are made through the homeserver's shared-secret admin API by a script that reads the
password on stdin. Settings: `PROJECT_NAME`, `SITE_DIR`, `SERVER_VERSION`, `CLIENT_VERSION`, `MEMORY_LIMIT`,
`ACCOUNT_PASSWORD`, `START_LOCK`; `ACCOUNTS_ONLY=1` makes the accounts again; `COUNTS_ONLY=1` prints what a run could
change (each account's display name and rooms, the open invites).

## Not covered

- Direct messages, spaces, threads, replies, reactions, edits and redactions, files and pictures, polls, voice and
  video calls, widgets, the room directory and public rooms, roles and permissions changes, notifications settings,
  device verification between two devices, key backup and recovery keys, the account settings, other languages than
  English.
- Federation, registration, single sign-on and anything of a hosted service.

## Licence

MIT, see [LICENSE](LICENSE).

---

Logo: [Simple Icons](https://simpleicons.org) 16.37.0 `element.svg` (CC0-1.0), filled with its brand colour #0DBD8B;
the path is unmodified.
