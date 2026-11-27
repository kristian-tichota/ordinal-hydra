Feature: Arena
  A side game tests composable hydra builds against eight opponents without altering main-game state.

  Scenario: Duel and rewards
    Given an unlocked opponent
    When a duel ends past the goal of the opponent's lowest unwon tier
    Then that one tier pays Laurels or Golden Apples once
    And the main game pauses during playback
    And a losing duel rests that opponent for 15 s, doubling to at most 30 s until a win
    And no pre-duel count preview or mathematical formula appears in the interface

  Scenario: Composable build axes
    Given owned Regrowth options, Gift ranks, Brood mode, and Aspects
    Then the player combines one Regrowth law, one Gift rank as Rage or Brood, and at most one Aspect
    And owned Steady rungs and Gift ranks dial freely without cooldown
    And abilities require main-game progress and cost more Laurels in total than the Arena pays
    And refunding an ability returns Laurels immediately and rests all opponents for 15 s
    And a refunded ability shows its price again instead of a switch

  Scenario: Allies and progression order
    Given multiple open tiers that may bring allies
    Then the rules of every ally join the duel and the tier line shows each ally's token
    And the Arena pays fewer Laurels than all abilities cost, so reasoning about build costs reveals which open tiers to clear first
    And each tier is solvable on maximized hydras around the Factor Shift where it opens

  Scenario: Counterintuitive interactions
    Then opponent rules interact with Regrowth, Gift, and Aspects rather than cancelling one-for-one
    And Steady constants, Hardy, Chorus, Rage, Brood, and each Aspect each unlock wins other builds miss
    And Hubris measures the entering counter before Lull or Spire lowers it to 1
    And each opponent row displays its record, next goal, and terse hint, and the class bound and base when Zeus trims, without effective regrowth or starting counter
    And one shared line states the cut order, the effect of a cut, and the total that the goal is compared with
    And each hint states its deviation from that line as a compact plain action in the same terms
    And an opponent that combines rules names the opponents whose rules it combines
    And a won opponent keeps its hint
    And rows list open tiers first, then gated tiers, then won opponents
    And regrowth steps and laws form one pick group with exactly one marked option
    And a lost duel ends on a dimmed total
    And a refund announces its Laurels and the rest it causes

  Scenario: Lessons
    Given the Rules sub-tab, which lists the base rule and each revealed regrowth law, Brood, Aspect, and single-rule opponent
    When a lesson is started
    Then a duel on a small fixed hydra plays every cut at the base rate with that one rule and the free regrowth
    And each cut is labelled with its effect on the counter and on the neck
    And the header names the setup, a start drop and a changed hydra show before the first cut, and the result reads as the total
    And the lesson pays nothing and rests nobody
    And no lesson combines rules or shows a rule before its subject is revealed
    And the Rules sub-tab is marked as new when a rule is revealed, and until the first win
    And starting a duel ends a running lesson
    And Brood shows each unit of the Gift leaving the counter and growing out of the body as a root head
    And the Spire shows every root neck rising on one new neck
    And Skip ends a lesson at once

  Scenario: Weight classes
    Given a tier in a shared weight class
    When the hydra exceeds the class limit or reaches the ψ scale
    Then Zeus trims the duel hydra to the class limit with the class base as its counter
    And the Rules sub-tab states the trim rule while an open tier is trimmed
    And no single build sweeps the class limits

  Scenario: Challenge lockout
    When any Challenge or Omega Challenge is active
    Then the Arena tab stays, and its duels, purchases, dialing, and refunds are blocked
    And earned perks stay active and each one can be switched on or off

  Scenario: Duel playback
    Given an active Arena duel
    Then playback shows single cuts while time allows, then drains whole runs in turn so that the hydra ends on time
    And a click shortens the rest of the playback
    And each rendered hydra state is an exact ordinal reachable by step-by-step cuts
    And a winning duel stops once the live counter reaches the tier goal
    And the shown total follows every beat at any playback rate
