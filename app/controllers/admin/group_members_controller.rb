# frozen_string_literal: true

module Admin
  class GroupMembersController < BaseController
    MOST_AT_ONCE = 500

    before_action :set_group
    before_action :set_membership, except: :create

    # Adds everybody whose address is in the field and says which ones have no account.
    def create
      emails = params[:emails].to_s.downcase.split(/[\s,;]+/).compact_blank.uniq.first(MOST_AT_ONCE)
      people = User.where(email: emails).to_a
      added = people.count { |user| ::Groups::Members.add(@group, user, by: current_user, how: "added", role: role) }
      unknown = emails - people.map(&:email)

      flash[:notice] = t_context(".success", count: added) if added.positive? || unknown.empty?
      flash[:alert] = t_context(".unknown", count: unknown.size, list: unknown.first(5).to_sentence) if unknown.any?
      back
    end

    def update
      ::Groups::Members.change_role(@membership, role, by: current_user)
      flash[:notice] = t_context(".success", name: @membership.user.display_name)
      back
    end

    def destroy
      ::Groups::Members.remove(@membership, by: current_user)
      flash[:notice] = t_context(".success", name: @membership.user.display_name)
      back
    end

    private

    def set_group
      @group = Group.find(params[:group_id])
    end

    def set_membership
      @membership = @group.group_memberships.find(params[:id])
    end

    def role
      Role.for_groups.find_by(id: params[:role_id])
    end

    def back
      redirect_to admin_group_path(@group), status: :see_other
    end
  end
end
