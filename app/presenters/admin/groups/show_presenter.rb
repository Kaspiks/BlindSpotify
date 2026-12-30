# frozen_string_literal: true

module Admin
  module Groups
    class ShowPresenter < ::ShowPresenter
      HISTORY = 10

      def initialize(group:)
        super(object: group, decorator: false)
      end

      alias group object

      def memberships
        @memberships ||= group.group_memberships.includes(:role, :group_invitation, user: :role).order(created_at: :desc).to_a
      end

      def shares
        @shares ||= group.content_shares.includes(:item).to_a.select(&:item)
      end

      def invitations
        @invitations ||= group.group_invitations.includes(:created_by, :role, :group).newest_first.to_a
      end

      def events
        @events ||= group.access_events.newest_first.limit(HISTORY).to_a
      end

      def effects
        @effects ||= group.effects
      end

      def group_roles
        @group_roles ||= Role.for_groups.ordered.to_a
      end

      def suggested_emails
        User.where.not(id: memberships.map(&:user_id)).order(:email).limit(200).pluck(:email)
      end
    end
  end
end
