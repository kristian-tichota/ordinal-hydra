Feature: Tree
  Golden Apples and Lemmas buy leaves of one shared tree that speeds the main game.

  Scenario: Routes exclude each other
    Given four routes of three layers and a top
    Then each layer holds one Golden Apple leaf and one Lemma leaf
    And a second route that holds a currency doubles that currency's held cost
    And the full supply reaches one top but not two

  Scenario: Respec costs a reset
    When the player removes a leaf
    Then its currency returns at once
    And the run resets by the depth of the leaf, up to the largest reset reached

  Scenario: Each route leads somewhere
    Then a constant route leads while milestones come fast
    And a rising route leads at walls
    And a re-climb route leads after a Collapse
    And an achievement route leads in the late game
    And switching routes at resets beats staying on one route

  Scenario: Thresholds stay
    Then no leaf changes a cost, a goal, a cap, or an unlock
