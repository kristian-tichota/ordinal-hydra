Feature: Oracle machine
  The machine's rings write the hydra; the first stage climbs to psi(Omega_Omega).

  Scenario: Ring dials write varied hydras
    Given the machine runs
    When its rings advance and carry
    Then the hydra shows mixed-label collapses in normal form and never shrinks

  Scenario: Same run at any step size
    Given a run online at 60 frames per second, in 2 second steps, or in offline steps
    When the same time passes
    Then every carry, write, halt, Frequency level, and completion lands at the same moment

  Scenario: Tutorial up to Omega_omega
    Given the stage starts at psi(Omega_3)
    When the player buys Frequency and the rings count up to Omega_6
    Then the Limit folds the finite rings into Omega_omega and opens the Program

  Scenario: Label tape past Omega_omega
    Given the top ring's subscript walks the label tape of every term within s cells
    When the top ring completes its dial
    Then the subscript takes the next tape entry in true order and the top heads carry its floor

  Scenario: Tape length grows with completions
    Given the tape holds 4 cells plus one per three Challenge completions
    When the player changes the tape length within that bound
    Then the run restarts at the tape start and the goals below the new ceiling come within reach

  Scenario: Landmarks on the longest tape
    Given the 10-cell tape
    When the subscript passes every entry
    Then it visits epsilon_0, Gamma_0, the small and large Veblen ordinals, the BHO, and the nestings psi(Omega_psi(Omega_...))

  Scenario: Challenges as theorems
    Given a Challenge rule drawn from computability theory
    When the player enters with the farming build, too early, or without the rewards it needs
    Then the run halts, stalls, or runs out of fuel before the goal

  Scenario: Halting Problem predictor
    Given the Oracle predicts each subscript from the machine at the last one
    When a subscript follows no change the Oracle cannot foresee
    Then the run halts, and a bit of Omega passes one such subscript

  Scenario: Recursion Theorem fixed point
    Given the first subscript steps rewrite the fixed Program by a column map
    When the rewritten Program gives its own machine the same speed, carries, tapes, and start, Challenge rewards aside
    Then the run survives the rewrite, and otherwise it halts

  Scenario: Busy Beaver champion
    Given Omega_1 burns fuel per entry and refuels per subscript written
    When the machine is the thriftiest that still burns more than it refuels
    Then it halts between the goal and the tape's ceiling, while thriftier machines run on to the ceiling

  Scenario: Turing Jump relative to an oracle run
    Given the previous run left the places its rings last stood on
    When a Turing Jump ring rests on its oracle's place, or on any place after an empty oracle
    Then the run halts; the second completion needs a Turing Jump run short of completion as its oracle, the third one its own oracle halted

  Scenario: Kolmogorov Complexity conditional description
    Given the first Kolmogorov Program is fixed and writes at most 2^s subscripts on s cells
    When Q4 starts the run at psi(Omega)
    Then a 5-instruction Program reaches the goal that no Program reaches from omega

  Scenario: Chaitin's Omega Kraft sum
    Given each halting Program adds 2^-(n+1) to Omega
    When a counted Program is a prefix or an extension of it, or Omega would pass the goal
    Then it adds nothing, so only a prefix-free set summing exactly to the goal completes

  Scenario: Closing the tape
    Given every Challenge is complete and the 10-cell tape stands at its ceiling
    When the player closes the tape
    Then the top ring becomes Omega_Omega, the hydra reads psi(Omega_Omega), and the stage ends

  Scenario: Saves survive rule changes
    Given a main-game save without Oracle state, or an Oracle save under other, missing, or newer Challenge rules
    When it loads
    Then the main game, the Limit, States, Halts, the Program, every completion, and the tape its Halts reached stay
