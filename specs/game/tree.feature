Feature: Tree
  Trophies and Pieces buy leaves of one shared tree that speeds the main game.

  Scenario: Routes exclude each other
    Given four routes of three layers and a top
    Then each layer holds one Trophy leaf and one Piece leaf
    And a second route that holds a currency doubles that currency's held cost
    And the full supply reaches one top but not two
    And the root's last two levels take exactly the supply one full route leaves
    And Piece leaves that refine a route's first Trophy leaf need that leaf

  Scenario: Skill tree
    Then the routes stand as stems from one root with an icon per leaf and the currency in the leaf's shape
    And every route and leaf name states its effect
    And hovering any leaf shows its effect immediately
    And an unpurchased leaf shows its prerequisite, taxed price or shortfall
    And a held leaf shows its reset and the time since the last one
    And the panel names Trophies and Pieces beside their icons and shows the game speed

  Scenario: Respec costs a reset
    When the player removes a leaf
    Then its currency returns at once
    And the run resets by the depth of the leaf, up to the largest reset reached
    And inside the Incrementyverse only its ordinal resets

  Scenario: Collapse-depth respec warns first
    When a removal would cause a Collapse reset
    Then a blocking overlay lists what the player loses before anything resets
    And only a settings switch, on by default and for older saves, turns the overlay off
    And removals with smaller resets act as before

  Scenario: Each route leads somewhere
    Then the rising and constant routes together lead before the first Collapse
    And a re-climb route leads from a Collapse into the Omega Challenges
    And an achievement route leads in the late Omega Challenges and the Incrementyverse
    And switching routes at resets beats staying on one route

  Scenario: Thresholds stay
    Then no leaf changes a cost, a goal, a cap, or an unlock
