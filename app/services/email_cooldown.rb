# frozen_string_literal: true

# One email of a kind to one account every few minutes, so nobody's inbox can be flooded through our forms.
module EmailCooldown
  WAIT = 5.minutes

  # True when an email may go out now; the next one has to wait.
  def self.start(kind, id)
    Rails.cache.is_a?(ActiveSupport::Cache::NullStore) ||
      Rails.cache.write("email_cooldown/#{kind}/#{id}", 1, expires_in: WAIT, unless_exist: true).present?
  end
end
