Feature: Arena
  A second game measures the hydra against opponents without resetting the main game.

  Scenario: Duel
    Given an unlocked opponent
    When the player duels
    Then a copy of the current hydra is slain by the opponent's style
    And the result is the number of blows withstood
    And early battles play out blow by blow to the end

  Scenario: Laurels pay for records only
    When a result passes a new stamina tier
    Then the tier pays Laurels once
    And some tiers unlock a perk

  Scenario: Abilities require main progress
    Given enough Laurels
    When the gate of a rung, charm, or Rage step is not met
    Then it cannot be bought

  Scenario: A wrong guess costs time
    When a duel wins no tier
    Then the opponent rests for 30 s
    And no count is shown before a duel

  Scenario: Every rule has a counter
    Then steady regrowth ignores Lull and Volley
    And each charm cancels one rule for one rung of regrowth
    And the best loadout changes as the hydra and the rungs grow

  Scenario: Puzzles ease with progress
    Then a stronger hydra eventually wins a tier with a weaker loadout

  Scenario: Rewards stay minor
    Then perks add convenience and metrics
    And Vigor speeds automation by a bounded factor
