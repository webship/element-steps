Feature: Rooms and messages
  As a member of a team
  I want to make a room, write in it and leave it
  So that a conversation has a place of its own

  Scenario: A new room takes a message and is left again
    Given I am logged in as "alice"
    When I create the room "Weekly sync" with the topic "Plans for the week"
    Then I should be in the room "Weekly sync"
    And the room list should show the room "Weekly sync"
    When I send the message "Hello from Alice"
    Then the timeline should show the message "Hello from Alice"
    And the timeline should not show the message "Goodbye"
    When I leave the room "Weekly sync"
    Then the room list should not show the room "Weekly sync"
    And I should not be in the room "Weekly sync"
