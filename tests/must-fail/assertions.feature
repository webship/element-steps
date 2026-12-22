@must-fail
Feature: Assertions that must fail
  Each scenario asserts what the test site is not, at its last step. tests/check-must-fail.js runs them and checks
  that each one fails with the message of its description, a hint and the page, so that a step that would pass
  anywhere is caught. The rooms three of them make are left by the scenario tagged @must-fail-cleanup.

  Scenario: An account is not another
    Fails with: No session is open as "bob".
    Given I am logged in as "alice"
    Then I should be logged in as "bob"

  Scenario: A signed-in account is not a visitor
    Fails with: A session is open, and it should not be.
    Given I am logged in as "bob"
    Then I should not be logged in

  Scenario: A visitor is not signed in
    Fails with: No session is open.
    When I try to log in as "alice" with a wrong password
    Then I should be logged in

  Scenario: An account that is not in the users registry
    Fails with: There is no account "carol" in worldParameters.users.
    Given I log in as "carol"

  Scenario: A wrong password is not refused with another message
    Fails with: The login form does not say "Account locked".
    When I try to log in as "bob" with a wrong password
    Then the login should be refused with "Account locked"

  Scenario: A right password is not refused
    Fails with: The login was not refused: a session is open.
    When I log in as "alice"
    Then the login should be refused with "Incorrect username"

  Scenario: A visitor has no user menu
    Fails with: There is no user menu to sign out from: nobody is signed in on this page.
    When I try to log in with the username "nobody" and the password "Not-the-password-1"
    And I log out

  Scenario: A room that is not there is not in the room list
    Fails with: The room list shows no room "No such room".
    Given I am logged in as "alice"
    Then the room list should show the room "No such room"

  Scenario: A room that is not there does not open
    Fails with: The room list shows no room "No such room".
    Given I am logged in as "bob"
    When I open the room "No such room"

  Scenario: An invite that was not sent is not in the room list
    Fails with: The room list shows no invite to the room "No such room".
    Given I am logged in as "bob"
    Then the room list should show an invite to the room "No such room"

  Scenario: An invite that was not sent cannot be accepted
    Fails with: The room list shows no invite to the room "No such room".
    Given I am logged in as "bob"
    When I accept the invite to the room "No such room"

  Scenario: No room is open after signing in
    Fails with: The room "No such room" is not open.
    Given I am logged in as "alice"
    Then I should be in the room "No such room"

  Scenario: There is no composer without a room
    Fails with: There is no message composer here
    Given I am logged in as "alice"
    When I send the message "Nobody reads this"

  Scenario: There are no room settings without a room
    Fails with: No room is open, so there are no room settings to open.
    Given I am logged in as "alice"
    When I open the room settings

  Scenario: There is no member list without a room
    Fails with: No room is open, so there is no member list.
    Given I am logged in as "alice"
    Then the member list should show "Bob"

  Scenario: Settings that are not open cannot be closed
    Fails with: The room settings are not open.
    Given I am logged in as "alice"
    When I close the room settings

  Scenario: A message that was not sent is not in the timeline
    Fails with: The timeline shows no message "Never sent".
    Given I am logged in as "alice"
    When I create the room "Must fail one"
    Then the timeline should show the message "Never sent"

  Scenario: The topic of a room is not another
    Fails with: The room settings do not show the topic "Another topic".
    Given I am logged in as "alice"
    When I create the room "Must fail two" with the topic "The topic"
    Then the room settings should show the topic "Another topic"

  Scenario: A private room is not open to anyone
    Fails with: The room access is not "Anyone".
    Given I am logged in as "alice"
    When I create the room "Must fail three"
    Then the room access should be "Anyone"

  Scenario: A person who was not invited is not a member
    Fails with: The member list shows no "Bob".
    Given I am logged in as "alice"
    When I create the room "Must fail four"
    Then the member list should show "Bob"

  @must-fail-cleanup
  Scenario: The rooms of the assertions are left
    Given I am logged in as "alice"
    When I leave the room "Must fail one"
    And I leave the room "Must fail two"
    And I leave the room "Must fail three"
    And I leave the room "Must fail four"
