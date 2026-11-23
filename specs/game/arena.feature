Feature: Arena
  A second game measures the hydra against opponents without resetting the main game.

  Scenario: Duel
    Given an unlocked opponent
    When the player duels
    Then a copy of the current hydra is slain by the opponent's style
    And the result is the number of blows withstood
    And the battle plays as exact snapshots that show each regrowth, then thin runs of copies
    And the duel plays to its end within about thirty seconds, and the player can end it early

  Scenario: Records pay two currencies
    When a result passes the next stamina tier
    Then the duel wins that one tier, which pays Laurels or Golden Apples once
    And the main game pauses while the duel plays
    And the tier pays only when the duel ends
    And some tiers unlock a perk, which the player can switch off and on
    And Laurels buy only Arena abilities
    And only Golden Apples buy main-game bonuses

  Scenario: The Arena raises the game clock
    Given a game clock at a fifth of real time
    When the player holds the Sandals and Chariot boons with Golden Apples
    Then the clock reaches about twice real time
    And casual Arena play runs about twice as fast as Ordinal Markup

  Scenario: Boons ease the main walls
    Given Golden Apples
    Then boons open as the main game advances
    And apples move freely between boons
    And no set of tiers pays enough apples for every boon
    And no boon changes the booster count, a booster cost, or a Challenge goal

  Scenario: Abilities require main progress
    Given enough Laurels
    When the gate of a rung, charm, or Rage step is not met
    Then it cannot be bought

  Scenario: Loadout is visible per opponent
    Given a picked regrowth rung, worn charms, and Rage
    Then each opponent row shows its tiers won, its next goal, and the regrowth and starting counter its duel uses
    And a charm or Drain moves regrowth one owned rung down across both rung rows, ending at 1
    And Rage is no charm and Lull resets the starting counter to 1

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
    And the player learns rules and counters from terse hints and the duels
    And every opponent, rule, and charm follows its Greek myth
    And the best loadout changes as the hydra and the rungs grow

  Scenario: Super-opponents past the ψ jump
    Given a hydra on the ψ scale
    Then every opponent becomes a super-opponent with a second ladder of new rewards
    And the interface announces that the rules changed
    And a cut Ω head grafts r(n) nested copies, so counts follow H and G on Buchholz terms
    And the duel counter moves only with exact cuts and otherwise holds until the final count
    And Drain lowers Ω₂ necks, which a new charm cancels
    And the ladders span the Collapse, the Singularity, and the Omega Challenges

  Scenario: Puzzles ease with progress
    Then a stronger hydra eventually wins a tier with a weaker loadout

  Scenario: Rewards stay bounded
    Then perks add convenience and metrics
    And every boon has a level cap
