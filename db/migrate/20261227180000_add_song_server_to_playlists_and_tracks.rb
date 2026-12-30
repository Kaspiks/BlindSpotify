# frozen_string_literal: true

class AddSongServerToPlaylistsAndTracks < ActiveRecord::Migration[8.0]
  def change
    change_table :playlists, bulk: true do |t|
      t.string :spotify_url
      t.boolean :stems_enabled, default: false, null: false, comment: "Split songs into stems after a Spotify import"
      t.string :song_server_run, comment: "Id of the current background run; a run that finds another id here stops"
      t.datetime :song_server_seen_at, comment: "Last time the run did something, to notice one lost in a restart"
      t.string :song_server_error
      t.string :song_server_import, comment: "Import job id on the song server"
      t.integer :import_total, comment: "Songs in the Spotify playlist"
      t.integer :import_cursor, default: 0, null: false, comment: "Songs of the import job handled so far"
    end

    change_column_null :tracks, :deezer_id, true
    change_table :tracks, bulk: true do |t|
      t.string :stems_status, default: "none", null: false, comment: "none, waiting, splitting, ready or failed"
      t.string :stems_job, comment: "Separation job id on the song server"
      t.string :stems_error
    end
  end
end
