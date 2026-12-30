# frozen_string_literal: true

class AddTvModeToRooms < ActiveRecord::Migration[8.0]
  def change
    add_column :rooms, :tv_mode, :boolean, default: false, null: false,
      comment: "A TV screen runs this game; phones are controllers"
  end
end
