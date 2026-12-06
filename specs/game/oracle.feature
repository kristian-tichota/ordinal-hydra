Feature: Oracle machine
  The machine's rings write the hydra; the first stage climbs to psi(Omega_Omega).

  Scenario: Same run at any step size
    Given a run online at 60 frames per second, in 2 second steps, or offline
    Then every carry, write, halt, Frequency level, and completion lands at the same moment

  Scenario: Tutorial and label tape
    Given the stage starts at psi(Omega_3)
    When the rings count to Omega_6 and the player takes the Limit
    Then the top ring's subscript walks the label tape in true order, one entry per completed top dial

  Scenario: Halting Problem
    When a subscript is written with no accepted purchase since the last one
    Then the run halts

  Scenario: Recursion Theorem
    When a subscript is written
    Then every column gains instructions, wrapping past 4, and the machine runs the new build

  Scenario: Busy Beaver
    When the run's clock runs out
    Then the Challenge completes at or past the goal, and a build that outpaces the clock never ends

  Scenario: Turing Jump
    When a ring rests on the place it ended the reference run
    Then the run halts, unless that place lies past the ring's dial

  Scenario: Kolmogorov Complexity
    When an instruction is bought in the run
    Then the tape lengthens in place and the subscript or step budget follows the cell count

  Scenario: Chaitin's Omega
    When a run writes its subscript
    Then its Program is collected unless it is inside a collected one or holds one

  Scenario: Closing the tape
    Given every Challenge is complete and the 10-cell tape stands at its ceiling
    When the player closes the tape
    Then the hydra reads psi(Omega_Omega) and the stage ends

  Scenario: Saves survive rule changes
    Given an Oracle save under other, missing, or newer Challenge rules
    When it loads
    Then a Challenge run under old rules restarts outside it, and completions, Halts, States, the Program, and every reached tape stay
