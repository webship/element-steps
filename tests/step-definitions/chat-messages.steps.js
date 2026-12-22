/**
 * @file Messages: sending one in the room open now, and the messages its timeline shows.
 */
const { When, Then } = require('@cucumber/cucumber');
const h = require('./chat-helpers');

/**
 * Send a message in the room open now: it is typed into the composer ("Send a message…") as a person types, and sent
 * with Enter. The timeline then shows it.
 *
 * Example #1: When I send the message "Hello from Alice"
 * Example #2: And we send the message "The notes are ready"
 * Example #3: When send the message "Welcome Bob"
 * Example #4: Then I send the message "See you on Monday"
 * Example #5: Given I send the message "Hello"
 */
When(/^(?:I |we )*send the message "([^"]*)"$/, async function (text) {
  const page = this.page;
  await h.closeNotices(this);
  const box = page.getByRole('region', { name: 'Message composer' }).getByRole('textbox');
  await h.shown(this, box, {
    message: 'There is no message composer here: no room is open, or the account may not write in it.',
    found: async () => h.headings(this),
    hint: 'open a room first: When I open the room "Weekly sync"',
  }, 'page');
  await h.typeLocator(page, box, text, { world: this, name: 'Send a message…', leave: 'Enter', expect: false });
  const sent = h.timelineMessages(this).filter({ hasText: text });
  await h.shown(this, sent, {
    message: `The message "${text}" did not show in the timeline after it was sent.`,
    found: async () => `the last messages ${h.quoted(await h.lastMessages(this))}`,
    hint: 'check the room status bar: the account may not be allowed to write here.',
  }, 'step');
});

/**
 * The timeline of the room open now shows a message that holds the text given (or does not: "not"). A message of an
 * encrypted room sent before this device signed in shows as one it cannot decrypt, not as its text.
 *
 * Example #1: Then the timeline should show the message "Hello from Alice"
 * Example #2: Then the timeline should not show the message "Goodbye"
 * Example #3: And the timeline should show the message "Welcome Bob"
 * Example #4: Then timeline should show the message "Hello"
 * Example #5: Then the timeline should show the message "Alice invited Bob"
 */
Then(/^(?:the )*timeline should( not)* show the message "([^"]*)"$/, async function (negate, text) {
  const message = h.timelineMessages(this).filter({ hasText: text });
  if (negate) {
    await h.gone(this, message, { message: `The timeline shows the message "${text}".` });
    return;
  }
  await h.shown(this, message, {
    message: `The timeline shows no message "${text}".`,
    found: async () => `the last messages ${h.quoted(await h.lastMessages(this))}`,
    hint: 'a message sent before the account joined, or before this device signed in to an encrypted room, does not show its text: send it after, or make the room without encryption.',
  }, 'step');
});
