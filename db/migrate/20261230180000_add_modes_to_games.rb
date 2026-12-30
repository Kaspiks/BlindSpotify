# frozen_string_literal: true

# Playing alone has the same three modes as a room.
class AddModesToGames < ActiveRecord::Migration[8.0]
  def change
    change_table :games, bulk: true do |t|
      t.string :mode, null: false, default: "classic", comment: "classic, timeline or year"
      t.integer :target, null: false, default: 7, comment: "Cards that win a timeline or year game"
      t.jsonb :cards, null: false, default: [], comment: "Ids of the songs won as cards"
      t.jsonb :round, comment: "The answer to the current song once its blind is open"
      t.integer :named_right, null: false, default: 0
    end
  end
end
