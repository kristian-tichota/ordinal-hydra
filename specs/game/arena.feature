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
    When the gate of an ability step is not met
    Then the step cannot be bought

  Scenario: Opponent styles are distinct functions
    Then Hercules yields the Hardy count
    And Apollo yields the slow-growing count
    And Orpheus sums the necks
    And Iolaus strips one tower level
    And Medea lowers the regrowth by one rung

  Scenario: Rewards stay minor
    Then perks add convenience and metrics
    And Vigor speeds automation by a bounded factor
