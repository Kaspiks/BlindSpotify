# frozen_string_literal: true

# A group or a person that something is allowed or blocked for directly.
module HasAccessRules
  extend ActiveSupport::Concern

  included do
    has_many :access_rules, as: :subject, dependent: :destroy, inverse_of: :subject
  end

  def effects
    access_rules.includes(:permission).to_h { |rule| [rule.permission.code, rule.effect] }
  end

  # { "playlists.play" => "deny", "tv_mode.access" => "" }. Empty takes the rule away. Returns what changed.
  def update_effects(wanted)
    before = effects
    wanted = wanted.to_h.slice(*Access::Registry.permissions.keys).transform_values(&:presence)
    changes = wanted.reject { |code, effect| before[code] == effect }
    return {} if changes.empty?

    ids = Permission.where(code: changes.keys).pluck(:code, :id).to_h
    transaction do
      changes.each do |code, effect|
        rule = access_rules.find_or_initialize_by(permission_id: ids.fetch(code))
        effect ? rule.update!(effect: effect) : rule.destroy!
      end
    end
    access_rules.reset
    changes
  end
end
