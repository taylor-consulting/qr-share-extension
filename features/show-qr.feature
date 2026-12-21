Feature: Show a QR code for the current page
  As a presenter
  I want a scannable QR code of the page I'm on
  So that people in the room can open it on their phones (JTBD-1)

  Background:
    Given QR Share is installed with only the "activeTab" permission

  @REQ-UI-01 @REQ-QR-01 @REQ-QR-04 @REQ-URL-05 @OD-1
  Scenario: Show QR for a web page
    Given the active tab shows "https://forms.office.com/r/AbCdEf1234"
    When I click the QR Share toolbar button
    Then a popup shows a QR code within 300 ms
    And the QR code decodes to exactly "https://forms.office.com/r/AbCdEf1234"
    And the QR code uses error correction level M or higher
    And no network request is made

  @REQ-UI-02 @OD-3
  Scenario: Look-alike domain is visible
    Given the active tab shows "https://аpple.com/login" where the first letter is Cyrillic
    When I open the popup
    Then the hostname is displayed as "xn--pple-43d.com"
    And the full URL "https://xn--pple-43d.com/login" is displayed under the QR code

  @REQ-UI-05 @OD-1 @OD-2
  Scenario: Open with the keyboard
    Given the active tab shows "https://example.com/"
    When I press Alt+Shift+Q
    Then the QR Share popup opens showing the QR code for "https://example.com/"

  @REQ-UI-06
  Scenario: Keyboard and screen-reader use
    Given the popup shows a QR code
    Then focus starts on "Copy QR image" with a visible focus ring
    And every action can be reached with Tab and activated with Enter or Space
    And status messages are announced by an aria-live region
