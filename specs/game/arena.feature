Feature: Arena
  A second game measures the hydra against opponents without resetting the main game.

  Scenario: Duel
    Given an unlocked opponent
    When the player duels
    Then a copy of the current hydra is slain by the opponent's style
    And the result is the number of blows withstood
    And early battles play out blow by blow to the end

  Scenario: Records pay two currencies
    When a result passes a new stamina tier
    Then the tier pays Laurels or Golden Apples once
    And some tiers unlock a perk
    And Laurels buy only Arena abilities
    And only Golden Apples buy main-game bonuses

  Scenario: The Arena raises the game clock
    Given a game clock at a fifth of real time
    When the player holds the Sandals and Chariot boons with Golden Apples
    Then the clock reaches about 1.6 of real time
    And casual Arena play runs about twice as fast as Ordinal Markup

  Scenario: Boons ease the main walls
    Given Golden Apples
    Then boons open as the main game advances
    And apples move freely between boons
    And no set of tiers pays enough apples for every boon

  Scenario: Abilities require main progress
    Given enough Laurels
    When the gate of a rung, charm, or Rage step is not met
    Then it cannot be bought

  Scenario: Refunds cost Arena time
    When the player refunds an ability or a boon level
    Then its Laurels or Golden Apples return at once
    And every opponent rests for 2 min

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

  Scenario: Rewards stay bounded
    Then perks add convenience and metrics
    And every boon has a level cap
