# Changelog

## 2.0.1 (2026-12-28)

- Optional notices are checked once after the page settles, with no literal 1500 ms (#4).
- Needs webship-js ^2.0.25.

## 2.0.0 (2026-12-22)

- First release: 25 steps for the Element web chat app (1.12) on a Matrix homeserver (Synapse 1.167), in five files:
  the session (sign in, with the identity reset a new device asks for; a refused sign-in; who is signed in; sign out;
  the notices of a new session), rooms (create, list, open, the room open now, leave), messages (send, the timeline),
  invites and members (invite, the invites of an account, accept or decline, the member list), and the room settings
  (tabs, name and topic, who may join, close).
- A test site built with DDEV (the official open-source images, a local homeserver with no federation, 1 GB caps) and
  CI on Node.js 24 and 26: the suite twice with the accounts' rooms and the open invites compared, and the assertions
  that must fail.
