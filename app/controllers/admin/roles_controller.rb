# frozen_string_literal: true

module Admin
  class RolesController < BaseController
    before_action :set_role, only: [:show, :edit, :update, :destroy]

    def index
      @presenter = build_index_presenter
    end

    def show
      @presenter = build_show_presenter
    end

    def new
      @role = Role.new
    end

    def create
      @role = Role.new(role_params)
      if @role.save
        AccessEvent.record("role_made", by: current_user, name: @role.name)
        redirect_to admin_roles_path, notice: t_context(".success")
      else
        render :new, status: :unprocessable_entity
      end
    end

    def edit
    end

    def update
      # Together: when something is wrong, the ticks of the form are not saved either.
      saved = Role.transaction { @role.update(role_params) || raise(ActiveRecord::Rollback) }
      if saved
        AccessEvent.record("role_changed", by: current_user, name: @role.name)
        redirect_to admin_role_path(@role), notice: t_context(".success")
      else
        render :edit, status: :unprocessable_entity
      end
    end

    def destroy
      if @role.destroy
        AccessEvent.record("role_deleted", by: current_user, name: @role.name)
        redirect_to admin_roles_path, notice: t_context(".success"), status: :see_other
      else
        redirect_to admin_roles_path, alert: @role.errors.full_messages.to_sentence, status: :see_other
      end
    end

    private

    def set_role
      @role = Role.find(params[:id])
    end

    def role_params
      params.require(:role).permit(:name, :description, :is_default, :for_groups, permission_ids: [])
    end

    def build_index_presenter
      roles = Role.includes(:permissions, :users).order(:name)
      Admin::Roles::IndexPresenter.new(roles: roles)
    end

    def build_show_presenter
      Admin::Roles::ShowPresenter.new(role: @role)
    end
  end
end
