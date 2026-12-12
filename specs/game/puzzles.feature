Feature: Puzzles
  Hand-cut challenges on one or two foe hydras in the Puzzles tab where cut order determines the outcome.

  Scenario: Puzzle variety
    Then puzzles require a count target, a cut limit, or an exact target tree silhouette
    And contests against an alternating opponent cover all count signs and both turn orders
    And puzzles with tools supply limited No regrowth, Bank, Label −1, and Freeze charges
    And late-game puzzles introduce Paired Graft Portals and two hydras with a shared counter
    And each puzzle isolates a distinct structural property of hydra ordinal arithmetic
    And no puzzle solution passes through the start of another puzzle

  Scenario: Progression map
    Then puzzles stand on a left-to-right map in the Puzzles tab with a dedicated tab icon
    And a puzzle shows once its main-game gate is met and its prerequisites show, and opens once its prerequisites are solved
    And plain contests stay in the pre-collapse lane, while crowned and late-game puzzles wait for the ψ scale
    And puzzles with 2-head hats wait until the main hydra has reached the BHO, while solved puzzles stay shown

  Scenario: Pieces
    When a puzzle is solved for the first time
    Then it pays Pieces by its difficulty, and Pieces buy leaves of the tree
    And each puzzle card shows its payout and one tool sign per tool charge
    And tool buttons show the tool name only, with the charges left when a puzzle gives more than one

  Scenario: Portals and tools
    Then regrowth aimed at a live portal entry attaches to its exit instead, in the same or the paired hydra
    And Label −1 lowers any labelled node by one without regrowth
    And Freeze locks the live counter for the rest of the attempt

  Scenario: Target silhouette and two hydras
    Then matching a target silhouette wins at once, without sweeping root heads
    And with two hydras the negative hydra lowers the shared counter, never below zero

  Scenario: Exhaustive verification
    Then exhaustive search proves each puzzle solvable and tight, with a unique winning key move
    And late-game mechanics and tools are strictly required by their puzzles
    And scripted heuristics fail on every puzzle outside a small gentle set

  Scenario: Contest play
    Given an optimal alternating opponent
    Then exactly one turn order forces a win

  Scenario: Late verdict and free retries
    Then a doomed attempt plays until resolved, out of cuts, or over 64 nodes
    And Undo and Restart cost nothing while the main game continues to run
