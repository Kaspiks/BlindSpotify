# frozen_string_literal: true

module Admin
  class TiersController < BaseController
    before_action :set_tier, only: %i[edit update destroy duplicate]

    def index
      @tiers = Tier.includes(:permissions).ordered
      @people = User.where(tier_ends_at: [nil, Time.current..]).group(:tier_id).count
    end

    def new
      @tier = Tier.new(permissions: Permission.where(code: Access::Registry.permissions.values.select(&:tiered?).map(&:code)))
    end

    def create
      @tier = Tier.new
      save(:new, "tier_made")
    end

    def edit; end

    def update
      save(:edit, "tier_changed")
    end

    def duplicate
      copy = Tier.new(name: t("admin.tiers.copy_name", name: @tier.name), description: @tier.description, limits: @tier.limits, permissions: @tier.permissions)
      return redirect_to admin_tiers_path, alert: copy.errors.full_messages.to_sentence, status: :see_other unless copy.save

      AccessEvent.record("tier_made", by: current_user, name: copy.name)
      redirect_to edit_admin_tier_path(copy), notice: t_context(".success"), status: :see_other
    end

    def destroy
      if @tier.destroy
        AccessEvent.record("tier_deleted", by: current_user, name: @tier.name)
        redirect_to admin_tiers_path, notice: t_context(".success"), status: :see_other
      else
        redirect_to admin_tiers_path, alert: @tier.errors.full_messages.to_sentence, status: :see_other
      end
    end

    private

    def set_tier
      @tier = Tier.find(params[:id])
    end

    def save(form, action)
      # Together: when something is wrong, the ticks of the form are not saved either.
      saved = Tier.transaction { @tier.update(tier_params) || raise(ActiveRecord::Rollback) }
      return render form, status: :unprocessable_entity unless saved

      AccessEvent.record(action, by: current_user, name: @tier.name)
      redirect_to admin_tiers_path, notice: t_context(".success"), status: :see_other
    end

    def tier_params
      params.require(:tier).permit(:name, :description, :is_default, permission_ids: [], limits: Access::Registry.limits.keys)
    end
  end
end
