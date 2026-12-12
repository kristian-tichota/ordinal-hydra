Feature: Ordinal loop
  The ordinal grows as a hydra and is traded for Ordinal Points.

  Scenario: Maximize keeps the number
    Given a hydra with a full last digit
    When the player maximizes
    Then the heads fuse into a taller neck
    And the Hardy number does not increase

  Scenario: Markup
    Given the Hardy number is at least 10240
    When the player performs a Markup
    Then the hydra resets
    And the player gains its value in base 10 as Ordinal Points

  Scenario: Slow-growing counter
    Given the hydra has passed psi of Omega once
    When the player switches the header count to slow-growing
    Then the header shows G of the ordinal at the base instead of H
    And its exact value while it is in reach, else only the expression

  Scenario: Factor Shift
    Given the player holds the shift cost
    When the player performs a Factor Shift
    Then the base decreases by 1 and one Factor is added

  Scenario: Markup on the psi scale
    Given the ordinal has reached epsilon zero at base 3 outside Challenge 1
    When the player performs a Markup or waits before owning both Tier 2 autobuyers
    Then the ordinal and OP advance together with Tier 1 autoclickers synced
    And Tier 2 progression after owning both autobuyers remains unchanged

  Scenario: Factor Boost and Challenges
    Given the ordinal passed epsilon zero
    When the player reaches the next boost mark
    Then a Factor Boost grants Boosters for upgrades and Challenges
    And an unlock upgrade opens once the Boosters earned, spent or not, reach its mark

  Scenario: Booster upgrade presets
    Given a named preset that lists Booster upgrades in a buy order
    When the player selects the preset
    Then the upgrades are bought in that order, and each one that is not affordable is skipped
    And the preset shows its total cost in Boosters

  Scenario: Challenge 8 keeps Tier 2 autobuyers
    Given bought Max All and Markup autobuyers
    When the player enters Challenge 8
    Then other paid Booster upgrades are refunded while the bought autobuyers stay active
    And only unlock upgrades can be bought there
    And idle Markup does not reset decrementy in Challenge 8

  Scenario: Challenge 8 stays open
    Given Challenge 8 has three completions before Sluggish Milestone 1.5
    When the player enters Challenge 8
    Then decrementy grows for Dark Upgrades while no goal shows

  Scenario: Bulk Factor Boost stages
    Given bulk boosting is on and a Factor Boost is ready
    Then the goal line and the Boosters tab show the Factor Boost marks already met
    And the next mark, with the goal bar filling from the last met mark

  Scenario: Bulk Challenge goals
    Given bulk Challenge completion is unlocked and a Challenge goal is met
    Then the goal line shows the Challenge goals already met
    And the next goal, with the goal bar filling from the last met goal

  Scenario: Incrementy
    Given the Incrementy upgrade
    When the ordinal is on the psi scale
    Then Incrementy grows and multiplies Tier 2
    And a Factor Boost resets it
    And Manifolds trade it for a permanent Dynamic Factor boost
    And a breathing dot on the closed Incrementy sub-tab marks an affordable upgrade or Manifold until Baseless automation buys them

  Scenario: Collapse
    Given the Bachmann–Howard ordinal or 25 Factor Boosts
    When the player collapses
    Then the run resets for Cardinals that reward fast Collapses
    And Cardinals assigned to ℵ₀, ℵ₁, and ℵ₂ boost Tier 1, Tier 2, and OP
    And a Collapse with few Factor Boosts unlocks Sluggish Milestones

  Scenario: Singularity
    Given Booster upgrade 20
    When the player raises the Singularity with Dark Manifolds, Manifolds, or ℵω
    Then the ordinal cap and the Factor Boost gain grow with the level
    And Singularity Functions unlock at level 20

  Scenario: Original pacing
    Then the cost tables and time walls match Ordinal Markup
    And offline time is applied on load

  Scenario: Incrementyverse entry
    Given the portal is open but the Dark Manifold and ℵω levels are below the entry level
    Then the Incrementyverse cannot be entered
    And every entry starts from the same state, so waiting longer gives no advantage

  Scenario: Incrementyverse ordinal
    Given the player is inside the Incrementyverse
    Then the header and the hydra show the Incrementyverse ordinal as Ordinal Markup writes it, up to ψ(Ω₂Ω2)
    And a Fractal Shift restarts it
