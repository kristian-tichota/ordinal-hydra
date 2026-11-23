Feature: Puzzles
  Hand-cut challenges on one or two foe hydras in the Puzzles tab where cut order determines the outcome.

  Scenario: Puzzle variety
    Then puzzles require a count target, a cut limit, or an exact target tree silhouette
    And contests against an alternating opponent cover all count signs and both turn orders
    And armed puzzles supply limited Brand, Note, Drain, and Freeze charges
    And late-game puzzles introduce Paired Graft Portals and Dual Hydras with a shared counter
    And each puzzle isolates a distinct structural property of hydra ordinal arithmetic
    And no puzzle solution passes through the start of another puzzle
    And crowned and late-game puzzles reveal once super-opponents unlock

  Scenario: Lemmas
    When a puzzle is solved for the first time
    Then it pays Lemmas by its difficulty
    And Lemmas sit in Theorems that only speed the game clock and move freely between them

  Scenario: Progression map
    Then puzzles stand on a left-to-right map in the Puzzles tab with a dedicated tab icon
    And plain contests stay in the pre-collapse lane without super-opponent gating
    And a puzzle is shown only when its main-game gate and all prerequisites are shown
    And a puzzle opens when all prerequisites are solved

  Scenario: Paired Graft Portals
    Given a live portal entry node and portal exit node
    When a non-seared cut would attach regrowth to the entry node
    Then the regrowth attaches to the exit node instead across the same or paired hydra
    And cloned nodes drop portal markers

  Scenario: Drain and Freeze tools
    When Drain targets any labelled leaf head or internal knot
    Then that node's label decreases by one without regrowth
    When Freeze activates
    Then the live counter locks for the remainder of the attempt and positive raises bank instead

  Scenario: Target silhouette and Dual Hydras
    When a puzzle defines a target silhouette
    Then matching the canonical target shape wins immediately without sweeping root heads
    When a puzzle pairs a positive and negative hydra on a shared counter
    Then negative root heads and Brands lower the shared counter down to zero

  Scenario: Exhaustive verification
    Then exhaustive search proves each puzzle solvable and tight within 32 cuts
    And each key move is the unique winning move at its position
    And late-game mechanics and tools are strictly required by their puzzles
    And scripted heuristics fail on every puzzle past the introductory set

  Scenario: Contest play
    Given an optimal alternating opponent
    When the player selects first or second turn order
    Then exactly one turn order forces a win

  Scenario: Late verdict and free retries
    Then a doomed attempt plays until resolved, out of cuts, or overgrown
    And Undo and Restart cost nothing while the main game continues to run
