# frozen_string_literal: true

module Admin
  class InvitationsController < BaseController
    before_action :set_invitation, only: %i[revoke renew]

    def index
      @presenter = Admin::Invitations::IndexPresenter.new(state: params[:state], group_id: params[:group_id], page: params[:page])
    end

    def new
      @invitation = GroupInvitation.new
    end

    # Without a group, the link only lets somebody make an account.
    def create
      @group = Group.find(params[:group_id]) if params[:group_id]
      @invitation = GroupInvitation.new(invitation_params.merge(created_by: current_user, group: @group))
      if @invitation.save
        record("link_made")
        redirect_to (@group ? admin_group_path(@group) : admin_invitations_path), notice: t_context(".success"), status: :see_other
      elsif @group.nil?
        render :new, status: :unprocessable_entity
      else
        @presenter = Admin::Groups::ShowPresenter.new(group: @group.reload)
        render "admin/groups/show", status: :unprocessable_entity
      end
    end

    def revoke
      @invitation.revoke!
      finish("link_stopped")
    end

    def renew
      return redirect_back_or_to(admin_invitations_path, alert: t_context(".ended"), status: :see_other) if @invitation.expires_at&.past? || @invitation.state == :used_up

      @invitation.update!(created_by: current_user)
      @invitation.regenerate!
      finish("link_renewed")
    end

    private

    def set_invitation
      @invitation = GroupInvitation.find(params[:id])
    end

    def finish(action)
      record(action)
      redirect_back_or_to(admin_invitations_path, notice: t_context(".success"), status: :see_other)
    end

    def record(action)
      action = "app_#{action}" if @invitation.general?
      AccessEvent.record(action, by: current_user, group: @invitation.group, link: @invitation.name)
    end

    def invitation_params
      given = params.require(:group_invitation).permit(:name, :max_uses, :expires_on, :role_id, :emails)
      day = Date.iso8601(given[:expires_on]) if given[:expires_on].present?
      { name: given[:name], max_uses: given[:max_uses].presence, expires_at: day&.end_of_day, role: Role.for_groups.find_by(id: given[:role_id]),
        emails: given[:emails].to_s.split(/[\s,;]+/) }
    rescue Date::Error
      raise ActionController::BadRequest
    end
  end
end
