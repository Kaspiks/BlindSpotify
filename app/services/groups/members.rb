# frozen_string_literal: true

module Groups
  # Every way into and out of a group goes through here, so each one ends up in the history.
  module Members
    class << self
      # how: "added", "invited" or "joined". Returns nil when they are in the group already.
      def add(group, user, by:, how:, role: group.joining_role, invitation: nil)
        membership = group.group_memberships.create_or_find_by!(user: user) do |created|
          created.role = role
          created.group_invitation = invitation
        end
        return unless membership.previously_new_record?

        AccessEvent.record("member_#{how}", by: by, user: user, group: group, role: membership.role&.name, link: invitation&.name)
        membership
      rescue ActiveRecord::RecordInvalid => e
        raise unless e.record.is_a?(GroupMembership) && e.record.errors.of_kind?(:user_id, :taken)
      end

      def remove(membership, by:)
        membership.destroy!
        action = by == membership.user ? "member_left" : "member_removed"
        AccessEvent.record(action, by: by, user: membership.user, group: membership.group)
      end

      def change_role(membership, role, by:)
        return if membership.role == role

        before = membership.role&.name
        membership.update!(role: role)
        AccessEvent.record("member_role", by: by, user: membership.user, group: membership.group, from: before, to: role&.name)
      end
    end
  end
end
