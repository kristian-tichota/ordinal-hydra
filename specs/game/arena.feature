Feature: Arena
  A side game tests composable hydra builds against eight opponents without altering main-game state.

  Scenario: Duel and rewards
    Given an unlocked opponent
    When a duel ends past the goal of the opponent's lowest unwon tier
    Then that one tier pays Laurels or Golden Apples once
    And the main game pauses during playback
    And a losing duel rests that opponent for 30 s, doubling with each further loss in a row up to 8 min until a win
    And no pre-duel count preview or mathematical formula appears in the interface

  Scenario: Composable build axes
    Given owned Regrowth options, Gift ranks, Brood mode, and Aspects
    Then the player combines one Regrowth law, one Gift rank as Rage or Brood, at most one charm, and the Spire form
    And owned Steady rungs and Gift ranks dial freely without cooldown
    And abilities require main-game progress and cost more Laurels in total than the Arena pays
    And refunding an ability returns Laurels immediately and rests all opponents for 2 min

  Scenario: Allies and deep tiers
    Given a tier that brings allies
    Then the rules of every ally join the duel and the tier line shows each ally's token
    And outside Heracles' ladder no build that first won a tier wins the next tier where that tier first opens
    And Laurels cover only the costliest build, so each tier on the route costs exactly the Laurels earned before it

  Scenario: Counterintuitive interactions
    Then opponent rules interact with Regrowth, Gift, and Aspects rather than cancelling one-for-one
    And lower Steady regrowth, zero Rage, Brood heads, Chorus, and Aspects each unlock wins naive builds miss
    And each opponent row displays its record, next goal, terse hint, and effective starting parameters
    And a regrowth that Hubris or Hydria lowers is marked on the row and on each cut

  Scenario: Weight classes
    Given a tier in a shared weight class
    When the hydra exceeds the class limit or reaches the ψ scale
    Then Zeus trims the duel hydra to the class limit with the class base as its counter
    And the best build family wins well before the limit, and the limit lowers the cheapest winning cost only slightly

  Scenario: Challenge lockout
    When any Challenge or Omega Challenge is active
    Then Arena duels, purchases, dialing, and refunds are blocked while earned perks remain active
