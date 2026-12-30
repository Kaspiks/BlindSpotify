# frozen_string_literal: true

class Access
  # Puts the permissions of config/access.yml into the database, and on a new installation the first roles and tier.
  # Safe to run again: it never touches roles and tiers that somebody has set up.
  module Setup
    class << self
      def call
        ActiveRecord::Base.transaction do
          sync_permissions
          Registry.start["roles"].each { |entry| add_role(entry) } if Role.default.nil?
          add_tier if Tier.default.nil?
          add_invite_only
          add_test_film
        end
        Access.forget
      end

      private

      def sync_permissions
        Permission.where.not(code: Registry.permissions.keys).destroy_all
        known = Permission.pluck(:code, :description).to_h
        Registry.permissions.each_value do |entry|
          next if known[entry.code] == entry.hint

          Permission.find_or_initialize_by(code: entry.code).update!(description: entry.hint)
        end
      end

      def add_role(entry)
        role = Role.find_or_initialize_by(name: entry["name"])
        role.update!(description: role.description.presence || entry["description"], is_default: entry["default"] || false,
                     for_groups: entry["in_groups"] || role.for_groups, permissions: Permission.where(code: entry["permissions"]))
      end

      # Not in config/seeds/settings.yml: seeding again would undo what an admin chose.
      def add_invite_only
        Setting.create_with(value: "true", value_type: "boolean", group: "accounts",
                            description: "New people need an invitation link to make an account. Turn it off to let anybody sign up.")
               .find_or_create_by!(key: "invite_only")
      end

      def add_test_film
        Setting.create_with(value: "false", value_type: "boolean", group: "how_to_play",
                            description: "Shows the testers' film to every visitor, signed in or not. It plays commercial songs, so only turn it on for a short test.")
               .find_or_create_by!(key: "test_film_for_everybody")
      end

      def add_tier
        entry = Registry.start["tier"]
        tier = Tier.find_or_initialize_by(name: entry["name"])
        tiered = Registry.permissions.values.select(&:tiered?).map(&:code)
        tier.update!(description: entry["description"], is_default: true, permissions: Permission.where(code: tiered))
      end
    end
  end
end
