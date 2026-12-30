# frozen_string_literal: true

class AddPlaylistManifestAndListeningTimes < ActiveRecord::Migration[8.0]
  def change
    add_column :playlists, :import_manifest, :json
    %i[games rooms].each do |table|
      add_column table, :listen_seconds, :integer, null: false, default: 30, comment: "0 plays the whole song"
    end
  end
end
