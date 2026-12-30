# frozen_string_literal: true

module Groups
  # Uses an invitation for somebody. Everything is checked again under a lock, so two people cannot share its last use.
  #
  # An invitation works once for each person. Somebody who was removed cannot come back with the link they still have.
  module RedeemInvitation
    # :joined, :member (they were in it already), :welcome (a new account without a group), :has_account, :unknown,
    # :revoked, :expired, :used_up, :closed, :other_person, :used
    Result = Data.define(:state, :group) do
      def in_group? = state == :joined || state == :member

      def accepted? = in_group? || state == :welcome
    end

    class << self
      # For somebody who has an account.
      def call(invitation, user)
        return Result.new(:unknown, nil) unless invitation && user&.active_for_authentication?

        invitation.with_lock do
          state = refusal(invitation, user) || join(invitation, user)
          Result.new(state, invitation.group)
        end
      end

      # For a new account: verifies its address in the same step. A link that ended after they signed up still counts.
      def admit(invitation, user)
        return Result.new(:unknown, nil) unless invitation

        invitation.with_lock do
          state = refusal_for_newcomer(invitation, user)
          state ||= user.confirm ? join(invitation, user) : :unknown
          Result.new(state, invitation.group)
        end
      end

      # Why this person cannot use it, or nil. :member counts too: there is nothing left to do.
      def refusal(invitation, user)
        return :has_account if invitation.general?
        return :member if invitation.group.member?(user) && !invitation.group.archived?
        return invitation.state unless invitation.usable?
        return :other_person unless invitation.for?(user)

        :used if invitation.group_invitation_uses.exists?(user: user)
      end

      private

      def refusal_for_newcomer(invitation, user)
        return :welcome if user.reload.confirmed?

        invitation.state(at: user.created_at) || (:other_person unless invitation.for_address?(user.email))
      end

      def join(invitation, user)
        unless invitation.general?
          role = invitation.role || invitation.group.joining_role
          joined = Members.add(invitation.group, user, by: user, how: "invited", role: role, invitation: invitation)
          return :member unless joined
        end

        invitation.group_invitation_uses.create!(user: user)
        invitation.increment!(:uses_count)
        AccessEvent.record("signed_up", user: user, link: invitation.name, maker: invitation.created_by&.display_name) if invitation.general?
        invitation.general? ? :welcome : :joined
      end
    end
  end
end
