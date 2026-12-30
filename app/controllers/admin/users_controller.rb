# frozen_string_literal: true

module Admin
  class UsersController < BaseController
    before_action :set_user, only: [:show, :edit, :update, :destroy]

    def index
      @presenter = build_index_presenter
    end

    def show
      @presenter = build_show_presenter
    end

    def edit
    end

    def update
      return render :edit, status: :unprocessable_entity if locks_themself_out?

      saved = User.transaction do
        @user.assign_attributes(user_params)
        @user.suspended_at = suspended ? @user.suspended_at || Time.current : nil
        @user.save || raise(ActiveRecord::Rollback)
        record_changes
        true
      end
      return render :edit, status: :unprocessable_entity unless saved

      redirect_to admin_user_path(@user), notice: t_context(".success"), status: :see_other
    end

    def destroy
      return redirect_to admin_users_path, alert: t_context(".yourself"), status: :see_other if @user == current_user

      AccessEvent.record("account_deleted", by: current_user, name: @user.display_name)
      @user.destroy
      redirect_to admin_users_path, notice: t_context(".success"), status: :see_other
    end

    private

    def suspended = params.dig(:user, :suspended) == "1"

    # There is always an admin left: the one who is doing this.
    def locks_themself_out?
      return false unless @user == current_user && (suspended || user_params[:admin] == "0")

      @user.errors.add(:base, :yourself)
    end

    def record_changes
      changes = @user.saved_changes
      note = ->(action, **details) { AccessEvent.record(action, by: current_user, user: @user, **details) }
      note.("account_role", to: (@user.role || Role.default)&.name) if changes.key?("role_id")
      note.("account_tier", to: (@user.tier || Tier.default)&.name, until: @user.tier_ends_at&.to_date&.iso8601) if changes.key?("tier_id") || changes.key?("tier_ends_at")
      note.(@user.admin? ? "account_admin" : "account_no_admin") if changes.key?("admin")
      note.(@user.suspended? ? "account_suspended" : "account_resumed") if changes.key?("suspended_at")
      rules = @user.update_effects(params.fetch(:effects, {}).permit!)
      note.("account_rules", rules: rules) if rules.any?
    end

    def set_user
      @user = User.find(params[:id])
    end

    def user_params
      params.require(:user).permit(:admin, :role_id, :tier_id).merge(tier_ends_at: end_of_tier)
    end

    def end_of_tier
      day = params.dig(:user, :tier_ends_on)
      Date.iso8601(day).end_of_day if day.present? && params.dig(:user, :tier_id).present?
    rescue Date::Error
      raise ActionController::BadRequest
    end

    def build_index_presenter
      Admin::Users::IndexPresenter.new(params: params)
    end

    def build_show_presenter
      Admin::Users::ShowPresenter.new(user: @user)
    end
  end
end
