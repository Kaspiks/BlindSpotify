# frozen_string_literal: true

# What people say about themselves when they sign up. The nickname is the column that was already there: name.
class AddProfileToUsers < ActiveRecord::Migration[8.0]
  def change
    change_table :users, bulk: true do |t|
      t.string :gender, comment: "woman, man, nonbinary or undisclosed. Empty: never asked"
      t.integer :birth_year
      t.string :country, comment: "Two-letter ISO code"
    end
  end
end
