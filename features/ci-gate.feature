Feature: Merge gate on main
  So that nothing reaches main without passing the test suite (OD-3)

  @REQ-CI-01
  Scenario: Pull request into main is gated
    Given a pull request targets main
    When the CI job "test" has not succeeded on its latest commit
    Then GitHub blocks the merge
    And no one, including repository admins, can bypass the block

  @REQ-CI-02
  Scenario: Skipped test or irreproducible package fails the gate
    Given the CI job "test" runs
    When any test is skipped
    Or two package builds of the same commit differ by even one byte
    Then the job fails
