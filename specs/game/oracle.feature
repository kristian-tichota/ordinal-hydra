Feature: Oracle machine
  The machine's rings write the hydra; the subscript walks a computed label tape toward psi(Omega_Omega).

  Scenario: Same run at any step size
    Given a run online at 60 frames per second, in 2 second steps, or offline
    Then every carry, write, and Frequency level lands at the same moment

  Scenario: Tutorial and label tape
    Given the stage starts at psi(Omega_3)
    When the rings count to Omega_6 and the player takes the Limit
    Then the top ring's subscript walks the label tape in true order, one entry per completed top dial

  Scenario: Milestones on the tape
    When the subscript passes a named ordinal or a tape ceiling
    Then the tape marks that milestone as passed and the next one as next

  Scenario: Replay
    Given the main game is set aside
    When the player enters a replay
    Then a new main game runs under the replay's rule in greyscale while the machine keeps running
    And reaching the OP goal completes the replay, speeds up the first ring, and restores the main game

  Scenario: Base 3 replay
    Given the replay starts at base 3
    When the player makes a Factor Shift
    Then the base rises by 1 and Markup OP is multiplied by 1,000
    And with R1 written the exponents stay in base 3

  Scenario: Closing the tape
    Given a run from omega on the end tape stands at its ceiling
    When the player closes the tape
    Then the hydra reads psi(Omega_Omega) and the stage ends

  Scenario: Saves survive rule changes
    Given an Oracle save from the removed machine Challenges
    When it loads
    Then a run inside a Challenge restarts, and Halts, States, the Program, and the tape stay
