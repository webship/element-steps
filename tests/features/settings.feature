Feature: Room settings
  As the person who made a room
  I want to change its topic and check who may join
  So that the room says what it is for and stays private

  Scenario: The topic is changed and the room stays invite only
    Given I am logged in as "alice"
    When I create the room "Release planning" with the topic "First topic"
    And I open the room settings
    Then the room settings should show the name "Release planning"
    And the room settings should show the topic "First topic"
    When I set the room topic to "Dates and owners"
    Then the room settings should show the topic "Dates and owners"
    And the room settings should not show the topic "First topic"
    When I open the "Security & Privacy" tab of the room settings
    Then the room access should be "Invite only"
    And the room access should not be "Anyone"
    When I close the room settings
    When I leave the room "Release planning"
    Then the room list should not show the room "Release planning"
