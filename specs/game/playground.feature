Feature: Playground
  A living gallery of milestone hydras that teaches how large each hydra is under different regrowth rules.

  Scenario: Opening
    Then the Playground opens after the second Factor Shift
    And milestones reached earlier are already in the garden

  Scenario: Milestones
    When the live ordinal first passes a milestone ordinal
    Then the exact hydra of that ordinal joins the playground and stays after resets
    And hydras stand in order along one rolling ground, each labelled with its ordinal and name
    And milestones past the Bachmann–Howard ordinal stay locked until an ending exists
    And an unreached milestone shows only a question mark

  Scenario: Size rules
    Then each plaque states the count under r(n) = n and under a fixed regrowth r(n) = c
    And each plaque names the hydra at which the fixed regrowth catches up
    And r(n) = 0 or 1 keeps every hydra tame

  Scenario: Play
    Given toys unlocked by feats, the first by solving any puzzle
    Then roots stay fixed while heads choose to rest, huddle with neighbouring hydras, or play with a toy
    And the kite is a leaning sail with a face that billows, leans into its motion, and trails a tail on a sagging string

  Scenario: Stuck toys
    Given a toy that lies beyond the reach of every head
    Then heads that want it strain toward it and turn sad
    And the player can pick it up and toss or throw it back
