Feature: Present the QR code to a room
  As a presenter
  I want a big, clean QR code on the projector
  So that attendees scan it quickly from their seats (JTBD-1)

  Background:
    Given the active tab shows "https://example.com/survey?id=42"
    And the QR Share popup is open

  @REQ-UI-03 @OD-1
  Scenario: Present the code to a room
    When I click "Present"
    Then a new tab shows the QR code at the largest crisp size that fits the window
    And the hostname "example.com" is shown in large text below it
    And a phone at 5 m from a 1 m wide projection decodes it on the first try

  @REQ-UI-04 @OD-1
  Scenario: Toggle full screen
    Given the Present view is open
    When I press "F"
    Then the view enters full screen and the toolbar is hidden
    And the QR code is re-sized to fill the screen
    When I press "F" again
    Then the view leaves full screen
