Feature: Arena
  A side game tests composable hydra builds against eight opponents without altering main-game state.

  Scenario: Duel and rewards
    Given an unlocked opponent
    When a duel ends past the lowest unwon goal on either ladder
    Then that one tier pays Laurels or Golden Apples once
    And the main game pauses during playback
    And a losing duel rests that opponent for 30 s
    And no pre-duel count preview or mathematical formula appears in the interface

  Scenario: Composable build axes
    Given owned Regrowth options, Gift ranks, Brood mode, and Aspects
    Then the player combines one Regrowth law, one Gift rank as Rage or Brood, and at most one Aspect
    And owned Steady rungs and Gift ranks dial freely without cooldown
    And abilities require main-game progress and tight Laurel budgets
    And refunding an ability returns Laurels immediately and rests all opponents for 2 min

  Scenario: Counterintuitive interactions
    Then opponent rules interact with Regrowth, Gift, and Aspects rather than cancelling one-for-one
    And lower Steady regrowth, zero Rage, Brood heads, Chorus, and Aspects each unlock wins naive builds miss
    And each opponent row displays its record, next goal, terse hint, and effective starting parameters
    And a regrowth that Hubris or Hydria lowers is marked on the row and on each cut

  Scenario: Super-opponents on the ψ scale
    Given a hydra on the ψ scale
    Then all eight opponents open a second ladder spanning Collapse, Singularity, and Omega Challenges
    And cuts follow Buchholz fundamental sequences with Girard-Wainer ranking for slow-growing results

  Scenario: Challenge lockout
    When any Challenge or Omega Challenge is active
    Then Arena duels, purchases, dialing, and refunds are blocked while earned perks remain active
