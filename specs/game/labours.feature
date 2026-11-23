Feature: Labours
  Hand-cut puzzles on a foe hydra, where only the order of the cuts matters.

  Scenario: Kinds
    Then Labours ask for a count of at least or exactly a target, or for at most a number of cuts
    And contests against a spoiler that cuts in turn use every goal sign and both seats
    And a few give boss weapons with limited charges
    And each Labour is built on one fact of the hydra's ordinal arithmetic
    And no Labour's solution passes through the start of another
    And the set stays small instead of filling every goal sign
    And some use crowned hydras, which open at the ψ jump

  Scenario: Map
    Then the Labours stand on one map from left to right, the easiest first
    And a Labour opens when the Labours linked to it from the left are solved
    And later columns need later main progress

  Scenario: Few clicks
    Then every Labour limits the cuts, and none allows more than 32
    And root heads fall without clicks once nothing else remains

  Scenario: One key move
    Then an exhaustive search proves each Labour solvable and tight
    And its key move is the only winning move at that point
    And no scripted rule-following player solves a Labour past the gentle ones

  Scenario: Contest
    Given a perfect spoiler
    When the player picks the first or the second seat
    Then one seat can force the goal and the other cannot

  Scenario: Foe hydra
    Then the Labour hydra has the shape of the player's hydra in the opponent colour
    And it sways less, and its heads glare at the pointer

  Scenario: Late verdict
    Then a doomed line plays on until the hydra is slain or the cuts are spent
    And root heads still fall by themselves once nothing else remains

  Scenario: Free retries
    Then Undo and Restart cost nothing
    And the main game keeps running
