Feature: Security boundary of the extension
  So that installing QR Share is low-risk (OD-3)

  @REQ-SEC-01 @REQ-SEC-03
  Scenario: Least privilege
    When I inspect manifest.json
    Then the only permission is "activeTab"
    And there are no host permissions, background scripts, content scripts or web-accessible resources

  @REQ-SEC-02 @REQ-SEC-07
  Scenario: No injectable code paths and no network
    When I inspect the extension pages
    Then the Content Security Policy is "default-src 'none'; script-src 'self'; ..." with no unsafe sources
    And no first-party code uses innerHTML, eval, fetch, XMLHttpRequest or WebSocket

  @REQ-SEC-04
  Scenario: Pinned supply chain
    When the test suite runs
    Then the vendored QR library matches its pinned SHA-256 hashes
    And its output matches the upstream reference implementation

  @REQ-SEC-05
  Scenario: No URL logging
    When I inspect first-party code
    Then there are no console logging calls

  @REQ-ERR-01
  Scenario: Unexpected error
    Given an unexpected error occurs while the popup or Present view starts
    Then I see a generic "Something went wrong" message
    And the message contains neither the URL nor the error details
