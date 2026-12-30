# frozen_string_literal: true

# Remembers an invitation while somebody signs in or makes an account, and uses it right after.
module FollowsInvitations
  extend ActiveSupport::Concern

  WAITS = 2.hours

  private

  def keep_invitation(invitation)
    session[:invitation] = { "key" => invitation.key, "until" => WAITS.from_now.to_i }
  end

  def waiting_invitation
    kept = session[:invitation]
    GroupInvitation.find_by(key: kept["key"]) if kept.is_a?(Hash) && kept["until"].to_i > Time.current.to_i
  end

  # Where to go after signing in. Joins the group of a waiting invitation on the way.
  # verified: what Accounts::Verify answered, when it has used the invitation just now.
  def path_after_signing_in(user, verified: nil)
    invitation = waiting_invitation || (user.invitation_key? && GroupInvitation.find_by(key: user.invitation_key))
    session.delete(:invitation)
    user.update_column(:invitation_key, nil) if user.invitation_key?

    result = verified if verified&.state
    result ||= Groups::RedeemInvitation.call(invitation, user) if invitation && !invitation.general?
    return root_path if result.nil? || result.state == :welcome

    in_group = %i[joined member].include?(result.state)
    flash[in_group ? :notice : :alert] = t("invitations.results.#{result.state}", group: result.group&.name)
    in_group ? group_path(result.group) : root_path
  end
end
