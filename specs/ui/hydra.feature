Feature: Hydra view
  The hydra is the visible state of the ordinal.

  Scenario: Living hydra
    Then necks undulate and a heartbeat travels from the body to the heads
    And heads blink, glance around, and turn smoothly toward what interests them
    And each new head grows at a varying spot among its identical siblings, also when a cut regrows heads
    And the animation follows the display refresh rate
    And motion never overshoots and the camera holds still while the hydra fits

  Scenario: Fast growth
    When the ordinal grows or resets faster than about five times a second
    Then at most about five heads appear per second, each of a higher tier
    And the terms that change faster stay hidden until growth slows
    And fast automatic resets show as the peak of their cycle
    And player commands show at once
    And heads that a rebuild removes fuse into the new head instead of retracting

  Scenario: Moods
    Given each head has a temperament from its place in the hydra
    When the player hovers a reset, a growth, or a fight button, presses buttons, rests on or pokes a head, or stays idle
    Then heads show it with eye shapes and posture

  Scenario: Challenge visuals
    When a regular Challenge is active
    Then the hydra alters its appearance, posture, motion, or attached marks to reflect that Challenge's rule
    And the visual change remains recognizable with zero heads and with a full canopy
    And reaching the Challenge goal illuminates the hydra with a blue completion ring and relaxes head strain

  Scenario: Gentle slaying
    When heads are cut
    Then they pop like bubbles into sparkles
    And the sparkles fly into the OP box, which bounces
    And nothing gory is shown

  Scenario: Opponents
    Then each opponent is a flat token in the shared opponent colour that carries its tool as a glyph and pulses softly on impact
    And each beat shows one attack: one eased crescent arc across the cut point, or one continuous glide across the groups that drain in turn
    And no beat repeats its attack, and no mark rests between beats
    And the arc stays in the cut for the whole of a long step-down
    And at high speed the arc holds at the cutting edge and glides between targets instead of flashing
    And one arc at full strength shows at every speed between
    And a duel shows no particles

  Scenario: Duels in the hydra's own shape
    When a duel starts
    Then every neck of the hydra straightens and glides to a place in the battle pose, and glides back after the duel
    And surplus necks fold onto a neighbour, and the copies of each queue unfold from its front
    And lens strands close into their necks and eyes fade as the hydra stiffens, and no part of the change is a fade of the whole hydra
    And with the Spire the whole hydra rises on one neck
    And a skip during the change turns the hydra toward the result
    And a duel keeps the hydra's shape with progressive depth tones, ringed branch knots, and bounded upper-arc angles
    And deep outer branches fold into compact buds instead of disappearing, and single-child power towers step at each knot
    And a neck fades toward the background as it shrinks
    And a group of identical necks queues behind the neck that is cut next, each smaller than the one before
    And a group too large to draw fades to a point, at any count
    And every group keeps its place while the groups in front of it empty and refill
    And a cut neck becomes one of its copies, and the other copies split off it and glide into place within the beat
    And a group that would repeat what was just shown drains in one sweep
    And a long step-down plays its first and last steps in full, and holds every group in place between
    And a hydra of tall necks fills the fan
    And a duel longer than its time plays the same beats faster: it starts at normal speed and only speeds up
    And a duel too long for any watchable speed drops whole groups under the blade in its last seconds
    And a duel never ends with the hydra fading in place
    And when the counter reaches 0 the core of the body goes out and every neck sinks to the ground
    And a skip during that death speeds it up and never removes the hydra at once
    And every beat of a large hydra is a cut, a step-down, or groups that drain in turn; no group vanishes in place
    And the hydra on a Spire stem fights exactly as it does without the stem, and each cut of a head on the stem adds stems to a queue behind it
    And when the stem is spent it retracts, and the smallest waiting stems stand up as ordinary necks and fight by the regular rules
    And a Spire hydra that fights as one root neck keeps that neck in one place, short, under an enlarged crown
    And a crown opened at a count too large to draw shows as endless and collapses in one motion
    And the counter shows an exact count
    And the motion stays continuous across beats with live framing, without idle pauses and without drops of tempo

  Scenario: Rules hinted, then shown
    Then each opponent and charm carries one terse, suggestive line
    And a won duel stops at the blow that reaches the goal and shows that hydra
    And an ability shows in the counter and in what regrows; a seared stump shows one red dot
    And a duel shows only what changes the count, the hydra, or the rules in play
    And the live counter and the running total show apart where they differ
    And each worn charm shows on the dueling hydra: water at the neck bases, a trunk under the hydra, or a band over the bare heads

  Scenario: Look
    Then the hydra is a flat teal node-link tree rooted in its body
    And each head is an arrowhead with slit eyes that points along its neck
    And every branch point is a visible knot
    And no two nodes overlap at rest
    And the palette is Solarized light with a toggle to dark
    And shape marks identity and colour marks role: hydra, currency, opponent, action
    And every currency has its own glyph in one shared currency colour
    And each tab and Challenge carries its own ink glyph

  Scenario: Beyond the Bachmann–Howard ordinal
    When the ordinal passes the Bachmann–Howard ordinal
    Then the hydra keeps growing as the exact Buchholz hydra of the shown mark
    And a labelled neck sprouts a mini-hydra of its label: one head for Ω, two for Ω₂
    And a Buchholz hydra keeps its stalk and settled necks while only its changed tail regrows

  Scenario: Large hydra
    When the tree has more ends than the head cap
    Then the shape of one copy is shown before its repeats
    And a folded branch or head standing for two or three copies shows each extra copy as a lens strand beside its neck, and more copies show a ×n badge
    And an end that stands for a hidden branch shows no ×n badge
    And when a copy leaves a folded head, its ×n badge swells once or its lens strand drops off and fades
    And the visible ends stay within the cap
    And crowded heads shrink and stagger instead of lengthening the necks

  Scenario: Quiet start
    Given a new game
    Then only the ordinal, Successor, Maximize, Markup, and an options icon are visible
    And each tab, section, ability step, and opponent appears once it becomes relevant
    And a newly revealed tab carries a dot until it is opened

  Scenario: Terse interface
    Then labels are names, numbers, and icons, and no text explains a mechanic
    And upgrades, Challenge rules and rewards, perks, and regrowth steps state their effect in one line
    And a purchase made in view flashes once
    And every action that resets the run acts only on a second press and names what it resets
    And header chips open their tabs
    And numbers follow the chosen notation, and recent messages stay listed in Statistics
    And a return after time away lists what was gained
    And a "Don't ask again" button or the Confirm resets switch lets those actions act at once, while hard reset always asks

  Scenario: Calm header
    When the ordinal grows on the ψ scale
    Then the header shows its exact ψ steps per second and the automation tier that drives them
    And at the ordinal cap the header says so
    And the ordinal abbreviates its nested slots instead of overflowing the header
    And on the ψ scale the ordinal shows two levels and changes at most once per second

  Scenario: Side-panel tabs
    Then every page, Puzzles and the Playground included, is a side-panel tab
    And the Playground and a played puzzle use the full stage beside the panel
    And the Tree tab covers a running duel or puzzle, which returns when the tab closes
    And a puzzle labels its goal, n, and cuts left, and pointing at a head shows what cutting it does
    And Challenges show as a flat list whose rows state rules, reward, goal, and entry without a click
    And Challenge text states shared phrases once and shows other Challenges as glyphs
    And opponents fit two lines each and perks are a two-column grid of switches

  Scenario: Access
    Then every action has a native button and a key
    And the arrow keys move along a focused tab strip
    And holding a tab pins it beside any second tab on wide screens
    And F3 shows a frame-time graph
