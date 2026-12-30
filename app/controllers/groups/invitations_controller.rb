# frozen_string_literal: true

module Groups
  # Links made by a member who may invite. They can only give the role every new member gets, so nobody can hand out
  # more than an admin decided.
  class InvitationsController < ApplicationController
    MOST_AT_ONCE = 20

    before_action :set_group

    def create
      return redirect_to group_path(@group), alert: t_context(".too_many") if own.usable.count >= MOST_AT_ONCE

      invitation = @group.group_invitations.new(created_by: current_user, name: params[:name], expires_at: 7.days.from_now, max_uses: params[:once] == "1" ? 1 : nil)
      if invitation.save
        AccessEvent.record("link_made", by: current_user, group: @group, link: invitation.name)
        redirect_to group_path(@group, anchor: "invite"), notice: t_context(".success"), status: :see_other
      else
        redirect_to group_path(@group), alert: invitation.errors.full_messages.to_sentence, status: :see_other
      end
    end

    def destroy
      invitation = own.find(params[:id])
      invitation.revoke!
      AccessEvent.record("link_stopped", by: current_user, group: @group, link: invitation.name)
      redirect_to group_path(@group, anchor: "invite"), notice: t_context(".success"), status: :see_other
    end

    private

    def set_group
      @group = Group.active.find(params[:group_id])
      authorize @group, :invite?
    end

    def own
      @group.group_invitations.where(created_by: current_user)
    end
  end
end
