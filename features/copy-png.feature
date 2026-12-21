Feature: Copy the QR code as an image for slides
  As someone building a presentation
  I want to paste a crisp QR image into my slide
  So that embedding a link takes seconds (JTBD-2)

  Background:
    Given the active tab shows "https://example.com/survey?id=42"
    And the QR Share popup is open

  @REQ-CP-01 @OD-2
  Scenario: Copy QR image for a slide
    When I click "Copy QR image"
    Then within 1 second the clipboard contains an image/png
    And the status reads "QR image copied. Paste it into your slide (Ctrl+V / ⌘V)."
    When I paste into PowerPoint, Google Slides or Keynote
    Then the pasted image decodes to "https://example.com/survey?id=42"

  @REQ-CP-02 @REQ-QR-02 @REQ-QR-03 @OD-2
  Scenario: Copied image is slide-ready
    When I click "Copy QR image"
    Then the PNG is at least 1024 x 1024 pixels with an integer number of pixels per module
    And it has a white quiet zone at least 4 modules wide on every side
    And the modules are pure black on pure white
    And it still decodes when scaled down to 3 cm wide on a slide

  @REQ-CP-03 @OD-2
  Scenario: Clipboard unavailable
    Given the browser does not allow writing images to the clipboard
    When I click "Copy QR image"
    Then the status tells me to use "Download PNG" instead
    And nothing is written to the clipboard

  @REQ-CP-04 @OD-2 @OD-3
  Scenario: Download fallback
    When I click "Download PNG"
    Then a file named "qr-example.com.png" is saved
    And the extension did not need the "downloads" permission
