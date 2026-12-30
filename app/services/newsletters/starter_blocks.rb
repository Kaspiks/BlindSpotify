# frozen_string_literal: true

module Newsletters
  # Ready-made newsletters to start from in the editor. Pictures are paths in public/email.
  # Everything said here must be true of the game: change it when the game changes.
  module StarterBlocks
    ANNOUNCEMENT = {
      name: "Announcement",
      subject: "Put BlindJam on the TV",
      preheader: "The TV plays the song. Everyone answers on their phone.",
      blocks: [
        { "id" => "announcement-banner", "type" => "banner", "tone" => "vocals", "src" => "/email/newsletter.png",
          "alt" => "Five characters cheering in front of an open blind", "eyebrow" => "TV mode",
          "title" => "One screen plays. Every phone answers." },
        { "id" => "announcement-top", "type" => "spacer", "size" => 16 },
        { "id" => "announcement-text", "type" => "text", "align" => "left",
          "html" => "<p>Open BlindJam on your TV and it plays the songs, runs the clock and keeps score.</p>" \
                    "<p>Everyone else opens the room on their phone. When it's your turn, name the song. " \
                    "Get it wrong and somebody else can steal the points.</p>" },
        { "id" => "announcement-button", "type" => "button", "label" => "Open a room", "url" => "https://blindjam.com/rooms/new",
          "tone" => "drums", "align" => "left" },
        { "id" => "announcement-space", "type" => "spacer", "size" => 16 },
        { "id" => "announcement-picture", "type" => "image", "src" => "/email/tv.png", "width" => 100, "rounded" => false, "align" => "center",
          "alt" => "A TV with the blind shut, and three phones that say Your turn, Steal and Listening", "link" => "" },
        { "id" => "announcement-guests", "type" => "heading", "level" => "2", "text" => "Guests don't need an account", "align" => "left", "color" => "ink" },
        { "id" => "announcement-guests-text", "type" => "text", "align" => "left",
          "html" => "<p>They type the six-character room code, pick a name and they're in. Only the host signs in.</p>" }
      ]
    }.freeze

    WHATS_NEW = {
      name: "What's new",
      subject: "Three ways to make BlindJam harder",
      preheader: "Collect songs by year, guess the year, or take the drums away.",
      blocks: [
        { "id" => "new-banner", "type" => "banner", "tone" => "drums", "src" => "/email/cards.png",
          "alt" => "Three action cards and a character with a sly look", "title" => "Your friends are getting too good at this",
          "text" => "Here are three ways to make the next game harder." },
        { "id" => "new-space", "type" => "spacer", "size" => 16 },
        { "id" => "new-timeline", "type" => "feature", "side" => "left", "src" => "/email/feature-timeline.png",
          "alt" => "Song cards from 1977 and 2003 with a hidden card between them", "title" => "Timeline",
          "html" => "<p>Win songs as cards and put each new one in order between the cards you have. Think a friend has it wrong? Pay a token and try to take it.</p>" },
        { "id" => "new-year", "type" => "feature", "side" => "right", "src" => "/email/feature-tv.png",
          "alt" => "A TV with two phones in front of it", "title" => "Name the year",
          "html" => "<p>Say the year the song came out. The others can pay a token to say a different one, and the closest gets the card.</p>" },
        { "id" => "new-cards", "type" => "feature", "side" => "left", "src" => "/email/feature-cards.png",
          "alt" => "Two action cards: Drum break and Bass overload", "title" => "Action cards",
          "html" => "<p>Change the song while somebody is guessing. Speed it up, muffle it, or take the drums out for 15 seconds.</p>" \
                    "<p>Taking parts out only works on songs that have been split into parts.</p>" },
        { "id" => "new-divider", "type" => "divider", "style" => "bars", "tone" => "ink" },
        { "id" => "new-how", "type" => "text", "align" => "left",
          "html" => "<p><strong>Where to find them:</strong> open a room, put it on the TV and pick the game in the TV lobby.</p>" },
        { "id" => "new-button", "type" => "button", "label" => "Open a room", "url" => "https://blindjam.com/rooms/new", "tone" => "drums", "align" => "left" }
      ]
    }.freeze

    GAME_NIGHT_INVITE = {
      name: "Game night invite",
      subject: "Host a BlindJam night",
      preheader: "A TV, a playlist and some phones. That's the whole list.",
      blocks: [
        { "id" => "night-banner", "type" => "banner", "tone" => "bass", "src" => "/email/subscribe.png",
          "alt" => "Two blindfolded characters listening in front of a shut blind", "title" => "Your place. Your playlist. Their guesses.",
          "text" => "A BlindJam night needs a TV, some music and a phone for everyone.",
          "label" => "Open a room", "url" => "https://blindjam.com/rooms/new" },
        { "id" => "night-heading", "type" => "heading", "level" => "2", "text" => "How to set it up", "align" => "left", "color" => "drums" },
        { "id" => "night-steps", "type" => "text", "align" => "left",
          "html" => "<ol><li><strong>Bring the music.</strong> Paste the link of a Deezer playlist and BlindJam imports it.</li>" \
                    "<li><strong>Open a room</strong> and put it on the TV.</li>" \
                    "<li><strong>Read out the code.</strong> Everyone joins from their phone, no account needed.</li></ol>" },
        { "id" => "night-tip-heading", "type" => "heading", "level" => "2", "text" => "Pick songs people half know", "align" => "left", "color" => "ink" },
        { "id" => "night-tip", "type" => "text", "align" => "left",
          "html" => "<p>The best rounds are the ones where everybody knows the song and nobody can name it. " \
                    "<a href=\"https://blindjam.com/playlists/new\">Import a playlist</a> before your guests arrive.</p>" },
        { "id" => "night-space", "type" => "spacer", "size" => 16 },
        { "id" => "night-characters", "type" => "characters", "seed" => "game night" }
      ]
    }.freeze

    # The song parts and tricks named here are the ones the demo has. Spotify import and the parts belong to the paid tier.
    SPOTIFY_PREVIEW = {
      name: "Spotify import and tester demo",
      subject: "Your music just became a whole new game 🎵",
      preheader: "Spotify import, songs in up to ten parts, and a demo song that is only for testers.",
      blocks: [
        { "id" => "spotify-banner", "type" => "banner", "tone" => "ink", "src" => "/email/demo-parts.gif",
          "alt" => "A blind opens slat by slat while characters listen", "title" => "Don't just listen. Play with music.",
          "text" => "What if your favourite songs could become a game? You get to find out before anybody else.",
          "label" => "Try the free demo", "url" => "https://blindjam.com/demo" },
        { "id" => "spotify-waiting", "type" => "heading", "level" => "1", "text" => "What's waiting for you?", "align" => "left", "color" => "ink" },
        { "id" => "spotify-import", "type" => "feature", "side" => "left", "src" => "/email/feature-spotify.png",
          "alt" => "A playlist link turning into song cards", "title" => "Bring your Spotify playlists",
          "html" => "<p>Paste the link of a playlist. BlindJam fetches the songs and turns them into a game about music your friends know.</p>" \
                    "<p><strong>Coming with our paid tier.</strong></p>" },
        { "id" => "spotify-parts", "type" => "feature", "side" => "right", "src" => "/email/feature-parts.png",
          "alt" => "The parts of a song as keys: some lit, some switched off", "title" => "More parts. More ways to play.",
          "html" => "<p>Those songs can be split into up to ten parts, from the kick drum to the backing vocals. Mute one, bring it back, or leave only the bass.</p>" \
                    "<p><strong>Coming with our paid tier.</strong></p>" },
        { "id" => "spotify-divider", "type" => "divider", "style" => "bars", "tone" => "ink" },
        { "id" => "spotify-already", "type" => "heading", "level" => "2", "text" => "Already on your game night", "align" => "left", "color" => "drums" },
        { "id" => "spotify-cards", "type" => "feature", "side" => "left", "src" => "/email/feature-cards.png",
          "alt" => "Two action cards: Drum break and Bass overload", "title" => "Action cards",
          "html" => "<p>A friend is about to name the song? Speed it up, muffle it, or make everybody lean in to hear it.</p>" },
        { "id" => "spotify-timeline", "type" => "feature", "side" => "right", "src" => "/email/feature-timeline.png",
          "alt" => "Song cards from 1977 and 2003 with a hidden card between them", "title" => "Three games in one",
          "html" => "<p>Name it, put it in the right place on your timeline, or say the year. The TV plays the song and everybody answers on their phone.</p>" },
        { "id" => "spotify-space", "type" => "spacer", "size" => 16 },
        { "id" => "spotify-demo", "type" => "banner", "tone" => "bass", "src" => "/email/demo-screen.png",
          "alt" => "The demo on a phone: a hidden song card, its parts and the action cards", "title" => "You're invited to try it first",
          "text" => "As one of our testers you get a demo with one of my own songs. Take it apart, play tricks on it, then name it.",
          "label" => "Try the free demo", "url" => "https://blindjam.com/demo" },
        { "id" => "spotify-free", "type" => "text", "align" => "left",
          "html" => "<p>You don't need a paid subscription for this demo. Sign in with your tester account and it opens.</p>" \
                    "<p><strong>This is just the beginning.</strong> More music and more ways to play are coming, and testers hear about them first.</p>" },
        { "id" => "spotify-characters", "type" => "characters", "seed" => "game night" }
      ]
    }.freeze

    ALL = { "announcement" => ANNOUNCEMENT, "whats_new" => WHATS_NEW, "game_night_invite" => GAME_NIGHT_INVITE, "spotify_preview" => SPOTIFY_PREVIEW }.freeze
  end
end
