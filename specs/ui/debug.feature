Feature: Debug tools
  Hidden playtesting tools jump to any stage of the game and edit progress directly.

  Scenario: Reveal
    When the Keys heading in Settings is clicked five times, or the page opens with ?debug
    Then a Debug sub-tab appears in Options and stays until switched off the same way

  Scenario: Checkpoints
    Then every save the pacing bot took at a first milestone, up to the end of the Incrementyverse, can be loaded
    And loading keeps the theme, notation, sound, and confirmation settings
    And Undo returns to the state before the last replacement, and a snapshot slot keeps one state

  Scenario: Time and edits
    Then time skips play real time as offline progress and report the gains
    And the game speed can pause or run up to 1000 times faster
    And Challenge and Omega Challenge completions, resources, Arena tiers, and puzzles can be set
    And the whole state can be read and applied as JSON
