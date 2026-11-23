Feature: Playground
  A living gallery of milestone hydras that teaches how large each hydra is under different regrowth rules.

  Scenario: Milestones
    When the live ordinal first passes a milestone ordinal
    Then the exact hydra of that ordinal joins the playground and stays after resets
    And milestones past the Bachmann–Howard ordinal stay locked until an ending exists
    And an unreached milestone shows only a question mark

  Scenario: Size rules
    Then each plaque states the count under r(n) = n and under a fixed regrowth r(n) = c
    And each plaque names the hydra at which the fixed regrowth catches up
    And r(n) = 0 or 1 keeps every hydra tame

  Scenario: Play
    Given toys unlocked by hard feats such as solving every contest puzzle
    Then roots stay fixed while heads choose to rest, huddle with neighbouring hydras, or play with a toy
