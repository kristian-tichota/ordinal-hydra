Feature: Arena
  A side game tests composable hydra builds against eight opponents without altering main-game state.

  Scenario: Duel and rewards
    Given an unlocked opponent
    When a duel ends past the opponent's lowest unreached goal
    Then that one goal pays Arena points or Trophies once
    And the main game pauses during playback
    And a losing duel puts that opponent on a 15 s cooldown, doubling to at most 30 s until a win
    And no pre-duel count preview or mathematical formula appears in the interface

  Scenario: Composable build axes
    Given owned regrowth options, start counter ranks, "As root heads", and modifiers
    Then the player combines one regrowth, one start counter rank added to the counter or as root heads, and one modifier at a time
    And owned regrowth constants and start counter ranks dial freely without cooldown
    And abilities require main-game progress and cost more Arena points in total than the Arena pays
    And refunding an ability returns Arena points immediately and puts all opponents on a 15 s cooldown
    And a refunded ability shows its price again instead of a switch

  Scenario: Extra rules and progression order
    Given multiple open goals that may bring extra rules
    Then the rules of every extra opponent join the duel and the row shows each one's sign and name inline
    And the Arena pays fewer Arena points than all abilities cost, so reasoning about build costs reveals which open goals to clear first
    And each goal is solvable on maximized hydras around the Factor Shift where it opens

  Scenario: Counterintuitive interactions
    Then opponent rules interact with regrowth, start counter, and modifiers rather than cancelling one-for-one
    And regrowth constants, regrowth = counter, regrowth = root necks + root heads, start counter bonuses, root heads, and each modifier each unlock wins other builds miss
    And Divided regrowth measures the entering counter before Drop to 1 or One root neck lowers it to 1

  Scenario: Names, inline rules, and rows
    Then every name states what its rule does, without imagery
    And an opponent's name is its rule, and a combined opponent joins the names of its parts
    And the Duels view states the base duel rule once at the top, plus the size limit rule while any open goal is trimmed
    And each revealed ability with a rule and each single-rule opponent displays its plain-language rule inline with a demo button
    And each opponent row shows its record, next score goal with its prize, and the Size limit tag and extra rules when they apply
    And finished opponents collapse to one line while keeping demo access for single-rule opponents
    And rows list open goals first, then gated goals, then finished opponents
    And regrowth steps and laws form one pick group with exactly one marked option
    And a lost duel ends on a dimmed score
    And a refund announces its Arena points and the cooldown it causes

  Scenario: Lessons
    Given the inline demo buttons in the Duels view
    When a lesson is started
    Then a duel on a small fixed hydra plays every cut at the base rate with that one rule and the free regrowth
    And each cut is labelled with its effect on the counter and on the neck
    And the header names the setup, a start drop and a changed hydra show before the first cut, and the result reads as the score
    And the lesson pays nothing and starts no cooldown
    And no lesson combines rules or shows a rule before its subject is revealed
    And starting a duel ends a running lesson
    And As root heads shows each unit of the start counter bonus leaving the counter and growing out of the body as a root head
    And One root neck shows every root neck rising on one new neck
    And Skip ends a lesson at once

  Scenario: Size limits
    Given a goal in a shared weight class
    When the hydra exceeds the size limit or reaches the ψ scale
    Then the duel hydra is cut to the size limit with the limit's base as its counter
    And the row shows the Size limit tag
    And the base rule bar states the size limit rule while an open goal is trimmed
    And no single build sweeps the size limits

  Scenario: Challenge lockout
    When any Challenge or Omega Challenge is active
    Then the Arena tab stays, and its duels, purchases, dialing, and refunds are blocked
    And earned perks stay active and each one can be switched on or off

  Scenario: Duel playback
    Given an active Arena duel
    Then playback shows single cuts while time allows, then drains whole runs in turn so that the hydra ends on time
    And a click shortens the rest of the playback
    And each rendered hydra state is an exact ordinal reachable by step-by-step cuts
    And a winning duel stops once the live counter reaches the goal
    And the shown score follows every beat at any playback rate
