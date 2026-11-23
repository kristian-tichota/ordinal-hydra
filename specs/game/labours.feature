Feature: Labours
  Hand-cut puzzles on a foe hydra, where only the order of the cuts matters.

  Scenario: Kinds
    Then five Labours each ask for a count of at least, at most, or exactly a target
    And five more are contests against a spoiler that cuts in turn
    And a few give boss weapons with limited charges
    And they run from an easy first one to a very hard last one
    And some use crowned and gem hydras, which open at the ψ jump

  Scenario: Few clicks
    Then every Labour limits the cuts, and none allows more than 32
    And root heads fall without clicks once nothing else remains

  Scenario: One key move
    Then an exhaustive search proves each Labour solvable and tight
    And its key move is the only winning move at that point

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
