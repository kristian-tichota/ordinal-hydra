Feature: Dummy
  A training hydra on the stage that the player builds and cuts by hand, built only from what the save has encountered.

  Scenario: Opening
    Given a solved puzzle or a won Arena tier
    Then the Dummy tab appears and its stage replaces the main hydra while it is current
    And the main game keeps running and the dummy pays nothing

  Scenario: Look
    Then the dummy is a stiff pastel cloth hydra on a post, with the hydra's slit-eyed heads and stitched seams
    And its straight rods sway gently at their knots while the post stays planted
    And it never changes mood and its eyes stay open

  Scenario: Encountered unlocks
    Then Label opens with labelled hydras
    And regrowth offers 0, 1, the Steady rungs whose Arena gates are met, and the counter law once the save has met it
    And the build limit grows with each Playground milestone reached
    And no build passes the largest ordinal the save has met

  Scenario: Node hover arc and preview
    When the pointer rests on a head, knot, or body
    Then an arc of action symbols around that node, turned to cover the least of the dummy, offers its applicable actions among Cut, Add, Label, and Prune
    And hovering an action previews its effect on the hydra and its resulting ordinal
    And hovering a head previews Cut with its regrown copies as faint ghosts and a copy or counter tag
    And clicking a head directly cuts it and clicking the body directly adds a head

  Scenario: Ordinal
    Then the dummy's ordinal shows under its post, in Cantor normal form when plain and as its written Buchholz ψ term when labelled, so different hydras never share a term
    And a hovered action shows the ordinal it leads to after an arrow

  Scenario: Unrolling regrowth
    When a head is cut
    Then the head drops away and each copy leaves its original in turn and glides onto its ghost
    And a cut that would overgrow the stage is refused

  Scenario: Folding
    When the dummy outgrows the stage
    Then identical copies stack behind one front copy with shadows and a count
    And branches far from the last change fold into stubs that open on a click
    And deeply nested necks shorten and recede

  Scenario: Free retries
    Then Undo steps back and Reset returns to the last build without cost
