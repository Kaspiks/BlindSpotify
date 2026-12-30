# frozen_string_literal: true

# Links that let new people make an account, made by somebody who may invite them. They give nothing else.
class InvitesController < ApplicationController
  MOST_AT_ONCE = 20

  before_action :check_permission

  def index
    @invitations = own.usable.newest_first
  end

  def create
    return redirect_to invites_path, alert: t_context(".too_many") if own.usable.count >= MOST_AT_ONCE

    invitation = own.new(name: params[:name], expires_at: 7.days.from_now, max_uses: params[:once] == "1" ? 1 : nil)
    if invitation.save
      AccessEvent.record("app_link_made", by: current_user, link: invitation.name)
      redirect_to invites_path, notice: t_context(".success"), status: :see_other
    else
      redirect_to invites_path, alert: invitation.errors.full_messages.to_sentence, status: :see_other
    end
  end

  def destroy
    invitation = own.find(params[:id])
    invitation.revoke!
    AccessEvent.record("app_link_stopped", by: current_user, link: invitation.name)
    redirect_to invites_path, notice: t_context(".success"), status: :see_other
  end

  private

  def check_permission
    redirect_to root_path, alert: t("controllers.invites.not_allowed") unless Access.for(current_user).can?("users.invite_new")
  end

  def own
    GroupInvitation.general.where(created_by: current_user)
  end
end
