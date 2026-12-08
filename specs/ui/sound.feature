Feature: Interaction sounds
  Player actions and their direct results sound softly and consistently.

  Scenario: Mild, consistent sounds
    Then every sound is synthesized from one small set of soft voices on one pentatonic scale
    And automatic purchases, resets, and growth stay silent
    And the Sound setting switches between off and three levels and starts at the middle level on a new save
    And a story interlude shows a sound switch beside Skip that turns sound on at the last level used

  Scenario: Puzzle cuts
    When a head is cut
    Then a pop sounds, higher for a deeper head, and the regrowth rises in quiet steps
    And a solve rings a short chime, and a loss a soft falling pair
