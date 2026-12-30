# frozen_string_literal: true

class AddFullSongImportsAndTrackStems < ActiveRecord::Migration[8.0]
  def change
    add_column :playlists, :full_song_import, :boolean, null: false, default: false
    add_column :tracks, :stems_warnings, :text
    add_column :tracks, :clip_start_seconds, :integer

    create_table :track_stems do |t|
      t.references :track, null: false, foreign_key: true, index: false
      t.string :name, null: false
      t.string :separator_model
      t.integer :sample_rate
      t.timestamps
      t.index [:track_id, :name], unique: true
    end
  end
end
