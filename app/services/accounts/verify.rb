# frozen_string_literal: true

module Accounts
  # Verifies the address of a new account, and uses the invitation it was made with. Every way to verify an address goes
  # through here: while the app is invite only, this is where an account without a working invitation stops.
  #
  # The invitation counts here and not when the form is sent, so a mistyped address does not use up a link.
  module Verify
    # state: what became of the invitation (see Groups::RedeemInvitation), or nil without one
    Result = Data.define(:verified, :state, :group) do
      alias_method :verified?, :verified
    end

    def self.call(user)
      return Result.new(user.confirm, nil, nil) if user.confirmed? || !user.invitation_key?

      invitation = GroupInvitation.find_by(key: user.invitation_key)
      used = Groups::RedeemInvitation.admit(invitation, user)
      return Result.new(false, used.state, nil) if !used.accepted? && Setting.invite_only?

      user.confirm unless used.accepted?
      user.update_column(:invitation_key, nil) if user.confirmed?
      Result.new(user.confirmed?, used.state, used.group)
    end
  end
end
