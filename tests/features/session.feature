Feature: Signing in and out
  As a member of a team
  I want to sign in to the chat app with my account and sign out again
  So that only I read and write as me

  Scenario: An account signs in and out
    Given I am logged in as "alice"
    Then I should be logged in as "alice"
    When I log out
    Then I should not be logged in

  Scenario: A wrong password is refused
    When I try to log in as "bob" with a wrong password
    Then the login should be refused with "Incorrect username and/or password."
    And I should not be logged in
