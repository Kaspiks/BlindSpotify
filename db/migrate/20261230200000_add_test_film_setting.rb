# frozen_string_literal: true

# Adds the setting "test_film_for_everybody", off.
class AddTestFilmSetting < ActiveRecord::Migration[8.0]
  def up
    Access::Setup.call
  end

  def down
    execute "DELETE FROM settings WHERE key = 'test_film_for_everybody'"
  end
end
