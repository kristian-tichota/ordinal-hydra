Feature: Hydra view
  The hydra is the visible state of the ordinal.

  Scenario: Living hydra
    Then heads sway, blink, and look at the pointer
    And the animation follows the display refresh rate

  Scenario: Gentle slaying
    When heads are cut
    Then they pop like bubbles into sparkles
    And nothing gory is shown

  Scenario: Look
    Then the hydra is a flat teal creature with hooded heads on thick curved necks
    And the palette is Solarized light with a toggle to dark

  Scenario: Access
    Then every action has a native button and a key
    And F3 shows a frame-time graph
