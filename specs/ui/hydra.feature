Feature: Hydra view
  The hydra is the visible state of the ordinal.

  Scenario: Living hydra
    Then necks undulate and a heartbeat travels from the body to the heads
    And heads blink and turn toward the pointer
    And the animation follows the display refresh rate

  Scenario: Gentle slaying
    When heads are cut
    Then they pop like bubbles into sparkles
    And nothing gory is shown

  Scenario: Opponents
    Then each opponent is a flat token that carries its tool as a glyph
    And the tool flies to every head that the opponent cuts
    And the heads track the tool

  Scenario: Look
    Then the hydra is a flat teal node-link tree rooted in its body
    And each head is an arrowhead with slit eyes that points along its neck
    And every branch point is a visible knot
    And no two nodes overlap at rest
    And the palette is Solarized light with a toggle to dark

  Scenario: Large hydra
    When the tree has more ends than the head cap
    Then the shape of one copy is shown before its repeats
    And a folded branch or head carries a ×n badge
    And the visible ends stay within the cap

  Scenario: Access
    Then every action has a native button and a key
    And F3 shows a frame-time graph
