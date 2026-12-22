Feature: Refuse URLs that must not become QR codes
  So that QR Share never broadcasts local, internal, dangerous or secret addresses (OD-3)

  @REQ-URL-01 @OD-3
  Scenario Outline: Non-web schemes are refused
    Given the active tab URL is "<url>"
    When I open the QR Share popup
    Then no QR code is shown
    And I see "QR codes are only made for regular web pages (http:// or https://). Browser, file and extension pages are not shared."
    And no copy, download or present buttons are shown

    Examples:
      | url                                   |
      | chrome://settings                     |
      | edge://extensions                     |
      | about:blank                           |
      | file:///C:/Users/joel/notes.txt       |
      | javascript:alert(1)                   |
      | data:text/html,<b>hi</b>              |
      | view-source:https://example.com       |
      | chrome-extension://abcdef/popup.html  |
      | moz-extension://1234/popup.html       |

  @REQ-URL-02 @OD-3
  Scenario: Address not available
    Given the browser withholds the active tab URL
    When I open the QR Share popup
    Then no QR code is shown
    And I see a message asking me to open a regular web page

  @REQ-URL-03 @OD-3
  Scenario: Credentials are refused
    Given the active tab URL is "https://user:secret@example.com/"
    When I open the QR Share popup
    Then no QR code is shown
    And I see that QR Share will not put credentials into a QR code

  @REQ-SEC-06 @OD-3
  Scenario: Tampered Present link
    Given the Present view is opened with the fragment "javascript:alert(1)"
    Then no QR code is shown
    And I see the scheme message plus instructions to reopen from the toolbar
