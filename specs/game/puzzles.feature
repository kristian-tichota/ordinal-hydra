Feature: Puzzles
  Hand-cut challenges on one or two foe hydras in the Puzzles tab where cut order determines the outcome.

  Scenario: Puzzle variety
    Then puzzles require a count target, a cut limit, or an exact target tree silhouette
    And contests against an alternating opponent cover all count signs and both turn orders
    And armed puzzles supply limited Brand, Note, Drain, and Freeze charges
    And late-game puzzles introduce Paired Graft Portals and Dual Hydras with a shared counter
    And each puzzle isolates a distinct structural property of hydra ordinal arithmetic
    And no puzzle solution passes through the start of another puzzle

  Scenario: Progression map
    Then puzzles stand on a left-to-right map in the Puzzles tab with a dedicated tab icon
    And a puzzle shows once its main-game gate is met and its prerequisites show, and opens once its prerequisites are solved
    And plain contests stay in the pre-collapse lane, while crowned and late-game puzzles wait for the ψ scale

  Scenario: Lemmas
    When a puzzle is solved for the first time
    Then it pays Lemmas by its difficulty, and Lemmas buy leaves of the tree

  Scenario: Portals and tools
    Then regrowth aimed at a live portal entry attaches to its exit instead, in the same or the paired hydra
    And Drain lowers any labelled node by one without regrowth
    And Freeze locks the live counter for the rest of the attempt

  Scenario: Target silhouette and Dual Hydras
    Then matching a target silhouette wins at once, without sweeping root heads
    And on Dual Hydras the negative hydra lowers the shared counter, never below zero

  Scenario: Exhaustive verification
    Then exhaustive search proves each puzzle solvable and tight, with a unique winning key move
    And late-game mechanics and tools are strictly required by their puzzles
    And scripted heuristics fail on every puzzle outside a small gentle set

  Scenario: Contest play
    Given an optimal alternating opponent
    Then exactly one turn order forces a win

  Scenario: Late verdict and free retries
    Then a doomed attempt plays until resolved, out of cuts, or overgrown
    And once no necks remain, the unused cuts run out under "Out of cuts", and each head on the body is then cut in turn as a player cut would, adding to n
    And Undo and Restart cost nothing while the main game continues to run
