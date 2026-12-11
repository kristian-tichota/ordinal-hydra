Feature: ITTM stage
  The machine's rings write the hydra; the subscript walks a computed label tape toward psi(Omega_Omega).

  Scenario: Same run at any step size
    Given a run online at 60 frames per second, in 2 second steps, or offline
    Then every carry, write, and Frequency level lands at the same moment

  Scenario: Tutorial and label tape
    Given the stage starts at psi(Omega_3)
    When the rings count to Omega_6 and the player takes the Limit
    Then the top ring's subscript walks the label tape in true order, one entry per completed top dial

  Scenario: Setting the tape
    When the player picks a cell of the drawn tape
    Then the tape takes that many cells and the run restarts at omega
    And the cells fill as the run passes each tape's ceiling

  Scenario: Fixed stage
    When the player folds or opens the panel
    Then the machine and the hydra keep their places

  Scenario: Milestones on the tape
    When the subscript passes a named ordinal or a tape ceiling
    Then the tape marks that milestone as passed and the next one as next

  Scenario: Replay
    Given the main game is set aside
    When the player enters a replay
    Then a new main game runs under the replay's rule in greyscale while the machine keeps running
    And reaching the target hydra in a base that can write it completes the replay, speeds up the first ring, and restores the main game

  Scenario: Replay boost from the current run
    Given the current run's subscript climbs toward the tape's ceilings
    Then Tier 1 in replays doubles per ceiling climbed and rises smoothly in between
    And a Halt, a Refund, or a tape change starts the factor over

  Scenario: Base 3 replay
    Given the replay starts at base 3
    When the player makes a Factor Shift
    Then the base rises by 1
    And with the upgrades the exponents stay in base 3 and Markup reads omega as 10 plus the Factor Shifts

  Scenario: Closing the tape
    Given the run on the end tape stands at its ceiling
    When the player closes the tape
    Then the hydra reads psi(Omega_Omega) and the stage ends

  Scenario: Saves under other rules
    Given an ITTM save under other rules
    When it loads
    Then the ITTM stage restarts at psi(Omega_3) and the main game stays whole
