# frozen_string_literal: true

# An ArUco card shows only its marker; the song appears when somebody scans it. Decks have no choice left.
class PrintOnlyTheMarker < ActiveRecord::Migration[8.0]
  def up
    execute "UPDATE playlists SET card_front = 'marker' WHERE card_front = 'marker_info'"
    change_column_comment :playlists, :card_front, "Front of the printed cards: info, or marker for only an ArUco marker"
    remove_column :aruco_decks, :card_front
  end

  def down
    add_column :aruco_decks, :card_front, :string, null: false, default: "marker"
  end
end
