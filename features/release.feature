Feature: Download a trusted release
  So that users get the extension from one place and can check it is the reviewed code (OD-5)
  Releases are built by .github/workflows/release.yml from a version tag on main.

  @REQ-REL-01 @REQ-REL-05 @OD-5
  Scenario: Publish a release from a version tag
    Given manifest.json, package.json and CHANGELOG.md all say version "1.2.0"
    And that commit is on main
    When a maintainer pushes the tag "v1.2.0"
    Then a GitHub Release "v1.2.0" is published
    And it has the assets "qr-share-chromium.zip", "qr-share-firefox.zip" and "SHA256SUMS"
    And its notes contain the CHANGELOG section for "1.2.0"
    And it is shown at /releases/latest

  @REQ-REL-02 @OD-5
  Scenario: Version mismatch blocks the release
    Given manifest.json says version "1.2.0"
    When a maintainer pushes the tag "v1.3.0"
    Then the release workflow fails before building
    And no release is published

  @REQ-REL-02 @OD-5
  Scenario: Tag not on main blocks the release
    Given a commit that exists only on a feature branch
    When a maintainer tags it "v1.2.0" and pushes the tag
    Then the release workflow fails
    And no release is published

  @REQ-REL-03 @OD-5 @OD-3
  Scenario: Failing or skipped tests block the release
    Given the tagged commit has a failing or skipped test
    When the release workflow runs
    Then it fails and no release is published

  @REQ-REL-04 @OD-5
  Scenario: A download can be verified
    Given I downloaded "qr-share-chromium.zip" and "SHA256SUMS" from the latest release
    When I check the zip against SHA256SUMS
    And I run "gh attestation verify qr-share-chromium.zip --repo taylor-consulting/qr-share-extension"
    Then both checks pass
    And the attestation names the release workflow and the tagged commit

  @REQ-REL-05 @OD-5
  Scenario: A version is never published twice
    Given a release "v1.2.0" already exists
    When the release workflow runs for "v1.2.0" again
    Then it fails without changing the existing release
