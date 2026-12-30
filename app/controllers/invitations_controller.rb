# frozen_string_literal: true

# The page behind an invitation link. Opening it changes nothing, because mail and chat apps open links by themselves.
class InvitationsController < ApplicationController
  include FollowsInvitations

  layout "unauthenticated"

  skip_before_action :authenticate_user!
  rate_limit to: 30, within: 3.minutes, with: -> { too_many_tries(root_path) }
  before_action :set_invitation

  def show
    return redirect_to root_path, notice: t("invitations.results.has_account") if @state == :has_account
    return redirect_to group_path(@invitation.group) if user_signed_in? && @state == :member

    keep_invitation(@invitation) if @state.nil? && !user_signed_in?
    render :show, status: @state ? :unprocessable_entity : :ok
  end

  def create
    return redirect_to invitation_path(params[:token]) unless user_signed_in?

    result = Groups::RedeemInvitation.call(@invitation, current_user)
    @state = result.state
    return redirect_to root_path, notice: t("invitations.results.has_account"), status: :see_other if @state == :has_account
    return render :show, status: :unprocessable_entity unless result.in_group?

    redirect_to group_path(result.group), notice: t("invitations.results.#{result.state}", group: result.group.name), status: :see_other
  end

  private

  def set_invitation
    # Keeps the link from other sites. Not "no-referrer": Turbo keeps the policy for the forms opened from here, the
    # browser then sends them with the origin "null", and Rails refuses them.
    response.headers["Referrer-Policy"] = "same-origin"
    response.headers["X-Robots-Tag"] = "noindex"
    @invitation = GroupInvitation.find_by_token(params[:token])
    @state = if @invitation.nil? then :unknown
    elsif user_signed_in? then Groups::RedeemInvitation.refusal(@invitation, current_user)
    else @invitation.state
    end
  end
end
