Feature: Puzzles
  Hand-cut challenges on a foe hydra in the Puzzles tab where cut order determines the outcome.

  Scenario: Puzzle variety
    Then puzzles require a count of at least or exactly a target, or at most a cut limit
    And contests against an alternating opponent cover all goal signs and both turn orders
    And armed puzzles supply limited tool charges
    And each puzzle isolates a distinct property of hydra ordinal arithmetic
    And no puzzle solution passes through the start of another puzzle
    And crowned puzzles reveal once super-opponents unlock

  Scenario: Progression map
    Then puzzles stand on a left-to-right map in the Puzzles tab with a dedicated tab icon
    And a puzzle is shown only when its main-game gate and all prerequisites are shown
    And a puzzle opens when all prerequisites are solved

  Scenario: Cut budget
    Then every puzzle limits cuts to at most 32
    And remaining root heads fall automatically once no necks remain

  Scenario: Exhaustive verification
    Then exhaustive search proves each puzzle solvable and tight
    And each key move is the unique winning move at its position
    And scripted heuristics fail on every puzzle past the introductory set

  Scenario: Contest play
    Given an optimal alternating opponent
    When the player selects first or second turn order
    Then exactly one turn order forces a win

  Scenario: Late verdict and free retries
    Then a doomed attempt plays until the hydra is slain, cuts run out, or the tree overgrows
    And Undo and Restart cost nothing while the main game continues to run
