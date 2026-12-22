Feature: Keep QR codes scannable from a distance
  So that every code QR Share produces works across a room (OD-1)

  @REQ-URL-04 @OD-1
  Scenario: At the limit
    Given the active tab URL is exactly 300 characters long after normalisation
    When I open the QR Share popup
    Then a QR code of version 13 or lower is shown

  @REQ-URL-04 @OD-1
  Scenario: Over the limit
    Given the active tab URL is 301 characters long after normalisation
    When I open the QR Share popup
    Then no QR code is shown
    And I see a message that the address is longer than 300 characters

  @REQ-URL-04 @OD-1
  Scenario: Non-ASCII characters count after percent-encoding
    Given the active tab URL is "https://example.com/" followed by 100 "é" characters
    When I open the QR Share popup
    Then no QR code is shown because the normalised URL exceeds 300 characters

  @REQ-URL-09 @OD-3
  Scenario: Oversized raw input
    Given the active tab URL string is longer than 4096 characters
    When I open the QR Share popup
    Then no QR code is shown
    And the address is rejected as too long without being parsed
