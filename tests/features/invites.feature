Feature: Invites
  As a member of a team
  I want to invite a colleague to a room, and answer an invite I get
  So that the right people talk in the right room

  Scenario: An invite is accepted and both write in the room
    Given I am logged in as "alice"
    When I create the room "Team news" without encryption
    And I invite "bob" to the room
    Then the member list should show "Bob"
    When I send the message "Welcome Bob"
    And I log in as "bob"
    Then the room list should show an invite to the room "Team news"
    When I accept the invite to the room "Team news"
    Then I should be in the room "Team news"
    And the timeline should show the message "Welcome Bob"
    And the member list should show "Alice"
    When I send the message "Thanks Alice"
    And I leave the room "Team news"
    And I log in as "alice"
    And I open the room "Team news"
    Then the timeline should show the message "Thanks Alice"
    When I leave the room "Team news"
    Then the room list should not show the room "Team news"

  Scenario: An invite is declined
    Given I am logged in as "alice"
    When I create the room "Support"
    And I invite "bob" to the room
    And I leave the room "Support"
    And I log in as "bob"
    Then the room list should show an invite to the room "Support"
    When I decline the invite to the room "Support"
    Then the room list should not show an invite to the room "Support"
