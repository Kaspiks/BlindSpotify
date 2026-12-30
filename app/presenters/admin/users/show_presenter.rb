# frozen_string_literal: true

module Admin
  module Users
    class ShowPresenter < ::ShowPresenter
      def initialize(user:)
        super(object: user, decorator: false)
      end

      def page_title
        user.display_name
      end

      def user
        object
      end

      def display_name
        user.display_name
      end

      def email
        user.email
      end

      def access
        @access ||= Access.for(user)
      end

      def role_name
        user.role&.name&.upcase_first || t_context(".by_default", name: access.role&.name&.upcase_first)
      end

      def tier_name
        return t_context(".by_default", name: access.tier&.name) unless user.tier
        return t_context(".tier_ended", name: user.tier.name, date: I18n.l(user.tier_ends_at.to_date, format: :long), now: access.tier&.name) if user.tier_ended?
        return user.tier.name unless user.tier_ends_at

        t_context(".tier_until", name: user.tier.name, date: I18n.l(user.tier_ends_at.to_date, format: :long))
      end

      def memberships
        @memberships ||= user.group_memberships.includes(:role, :group).order(:created_at).to_a
      end

      # [area, [[permission, decision], ...]], for everything the app can allow.
      def decisions
        Access::Registry.by_area.transform_values { |permissions| permissions.map { |permission| [permission, access.decision(permission.code)] } }
      end

      # What a permission is allowed or refused by, in words.
      def reason(decision)
        names = decision.sources.map { |source| t_context(".sources.#{source.kind}", name: source.name&.upcase_first) }.uniq.to_sentence
        t_context(".reasons.#{decision.reason}", sources: names.presence, tier: access.tier&.name)
      end

      def limits
        Access::Registry.limits.map { |key, name| [name, access.limit(key), access.used(key)] }
      end

      # Everything they can use with where it comes from: [item, rights, sources].
      def content
        @content ||= Access::RIGHTS.flat_map do |type, rights|
          own = type == "Playlist" ? user.playlists.order(:name).map { |item| [item, t_context(".own")] } : []
          given = access.shares.select { |share| share.item_type == type }
          groups = access.groups.index_by(&:id)
          items = type.constantize.where(id: given.map(&:item_id)).index_by(&:id)
          shared = given.filter_map { |share| [items[share.item_id], share.grantee_type == "User" ? t_context(".given") : groups[share.grantee_id]&.name] if items[share.item_id] }
          (own + shared).group_by(&:first).map do |item, sources|
            usable = rights.keys.select { |right| type == "Playlist" ? access.playlist?(item, right) : access.deck?(item, right) }
            [item, usable, sources.map(&:last).uniq]
          end
        end
      end

      def direct_shares
        @direct_shares ||= user.content_shares.includes(:item).to_a.select(&:item)
      end

      def events
        AccessEvent.where(user: user).newest_first.limit(10)
      end

      def admin?
        user.admin?
      end

      def created_at
        user.created_at
      end

      def provider
        user.provider&.titleize || "Unknown"
      end
    end
  end
end
