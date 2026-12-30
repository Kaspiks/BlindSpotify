# frozen_string_literal: true

module Admin
  class GroupsController < BaseController
    before_action :set_group, except: %i[index new create]

    def index
      @presenter = Admin::Groups::IndexPresenter.new(state: params[:state], query: params[:q], page: params[:page])
    end

    def show
      @presenter = Admin::Groups::ShowPresenter.new(group: @group)
      @invitation = @group.group_invitations.new
    end

    def new
      @group = Group.new
    end

    def create
      @group = Group.new
      save(:new, "group_made")
    end

    def edit; end

    def update
      save(:edit, "group_changed")
    end

    def duplicate
      copy = @group.copy
      copy.save!
      AccessEvent.record("group_made", by: current_user, group: copy)
      redirect_to edit_admin_group_path(copy), notice: t_context(".success"), status: :see_other
    end

    def archive
      @group.update!(archived_at: Time.current)
      AccessEvent.record("group_archived", by: current_user, group: @group)
      redirect_to admin_group_path(@group), notice: t_context(".success"), status: :see_other
    end

    def restore
      @group.update!(archived_at: nil)
      AccessEvent.record("group_restored", by: current_user, group: @group)
      redirect_to admin_group_path(@group), notice: t_context(".success"), status: :see_other
    end

    def destroy
      Group.transaction do
        AccessEvent.record("group_deleted", by: current_user, group: @group, members: @group.group_memberships.count)
        @group.destroy!
      end
      redirect_to admin_groups_path, notice: t_context(".success"), status: :see_other
    end

    private

    def set_group
      @group = Group.find(params[:id])
    end

    # The group and its rules are one form, so they are saved together or not at all.
    def save(form, action)
      @effects = params[:effects]
      saved = Group.transaction do
        changed = @group.update(group_params) || raise(ActiveRecord::Rollback)
        @group.image.purge_later if params[:remove_image] == "1" && @group.image.attached?
        AccessEvent.record(action, by: current_user, group: @group)
        rules = @group.update_effects(params.fetch(:effects, {}).permit!)
        AccessEvent.record("group_rules", by: current_user, group: @group, rules: rules) if rules.any?
        changed
      end
      return render form, status: :unprocessable_entity unless saved

      redirect_to admin_group_path(@group), notice: t_context(".success"), status: :see_other
    end

    def group_params
      params.require(:group).permit(:name, :description, :joining, :joining_role_id, :image).compact_blank.reverse_merge(description: nil, joining_role_id: nil)
    end
  end
end
