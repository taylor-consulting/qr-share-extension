Feature: Warn before broadcasting a risky link
  So that a presenter does not accidentally hand a room a secret or a dead link (OD-3, OD-1)
  Warnings are advisory: the QR code is still shown, because the heuristics have
  false positives and the presenter can see the full URL.

  @REQ-URL-06 @OD-3
  Scenario: Secret-looking parameter
    Given the active tab URL is "https://files.example.com/doc.pdf?token=S3cr3t"
    When I open the QR Share popup
    Then a QR code is shown
    And I see a warning that mentions "token"
    And the warning does not contain "S3cr3t"

  @REQ-URL-06 @OD-3
  Scenario: Secret in the fragment
    Given the active tab URL is "https://app.example.com/#access_token=abc"
    When I open the QR Share popup
    Then I see a warning that mentions "access_token"

  @REQ-URL-06 @OD-3
  Scenario: Warning stays with the presenter
    Given the Present view shows a URL with a secret-looking parameter
    Then the warning is shown in the toolbar
    And when I switch to full screen the warning is not shown to the room

  @REQ-URL-07 @OD-3
  Scenario: Plain http
    Given the active tab URL is "http://example.com/"
    When I open the QR Share popup
    Then I see a warning that the link is not encrypted

  @REQ-URL-08 @OD-1 @OD-3
  Scenario: Private or intranet host
    Given the active tab URL is "https://192.168.1.10/admin"
    When I open the QR Share popup
    Then I see a warning that phones may not be able to open it

  @REQ-URL-06 @REQ-URL-07 @REQ-URL-08
  Scenario: Ordinary link
    Given the active tab URL is "https://www.example.com/survey?id=42"
    When I open the QR Share popup
    Then no warning is shown
