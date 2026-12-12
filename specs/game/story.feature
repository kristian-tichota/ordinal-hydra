Feature: Story
  Story entries unlock at progress gates and play as full-screen interludes that the Journal replays.

  Scenario: Opening
    Given a save that has not begun
    Then the opening plays full screen with the interface hidden
    And Skip or Escape ends it, and it does not play again

  Scenario: Interlude at a gate
    Given an entry whose gate is met during play or during the offline progress at load
    Then it plays after a short delay, outside duels and puzzles
    And a quiet entry only joins the Journal with a notice

  Scenario: Existing saves
    Given a save that already met gates before the story existed
    Then those entries join the Journal as unread and none plays

  Scenario: Interactive scene
    Given a scene that waits for a cut
    Then the reader cuts a head of the drawn hydra under the game's regrowth rule
    And the counter and ordinal follow each cut

  Scenario: Continuous motion
    Then every change of the drawn hydra animates without jumps, an index shrinking away when its head loses it

  Scenario: Battle scene
    Given a scene in which the hydra fights itself
    Then each paragraph waits for the reader, and the battle stops until the reader goes on
    And the counter is drawn as towers of tens, chains of towers, arrows, and layers

  Scenario: Journal
    Then the Journal lists unlocked entries with their text and replays any of them
    And each tutorial segment shows as a small picture of its hydra that plays that segment alone

  Scenario: Scene maker
    Given the scene maker open in the browser
    Then each scene plays as in the game and can be paused, replayed, and entered at any step
    And text edits replay at once and Save writes them to the story file, keeping the previous version
    And each scene shows whether it is settled and whether it runs programmatic animation, whose parameters can be tuned
