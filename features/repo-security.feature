Feature: Repository security settings as code
  So that what ships was reviewed and only the maintainer can publish (OD-3)

  @REQ-ADM-01
  Scenario: Settings change only through review
    Given the repository's security settings live in scripts/admin/
    When someone wants to change a ruleset
    Then the change is a pull request that passes the CI check "test"
    And the maintainer applies it by re-running Set-RepoSecurity.ps1 from the merged main

  @REQ-ADM-02
  Scenario: Only an admin can push a release tag
    Given the ruleset "protect-release-tags" is active
    When a collaborator without the Admin role pushes the tag "v9.9.9"
    Then GitHub rejects the push
    And no release workflow starts

  @REQ-ADM-02
  Scenario: The maintainer publishes a release
    Given the maintainer has the Admin role
    When the maintainer pushes the tag "v1.2.0" on main
    Then the tag is accepted and the release workflow starts

  @REQ-ADM-03
  Scenario: Drift is reported
    Given someone changed the tag ruleset in the GitHub settings page
    When the maintainer re-runs Set-RepoSecurity.ps1
    Then the ruleset is restored from ruleset-tags.json
    And the row is OK only if GitHub's stored ruleset matches the file
