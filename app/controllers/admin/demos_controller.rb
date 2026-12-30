# frozen_string_literal: true

module Admin
  # Which songs testers can try, and which groups may.
  class DemosController < BaseController
    before_action :set_demo, only: %i[edit update destroy switch]

    def index
      @presenter = Admin::Demos::IndexPresenter.new
    end

    def new
      show_form(SongDemo.new)
    end

    def create
      @demo = SongDemo.new
      save("demo_added")
    end

    def edit
      show_form(@demo)
    end

    def update
      save("demo_edited")
    end

    # Opens or closes one song without the form. The parameter says which, so two clicks do no harm.
    def switch
      open = params[:enabled] == "1"
      return redirect_to admin_demos_path, status: :see_other if @demo.enabled? == open
      return redirect_to admin_demos_path, alert: @demo.errors.full_messages.to_sentence, status: :see_other unless @demo.update(enabled: open)

      record("demo_edited")
      redirect_to admin_demos_path, notice: t_context(open ? ".on" : ".off", song: name), status: :see_other
    end

    def destroy
      song = name
      @demo.destroy!
      AccessEvent.record("demo_deleted", by: current_user, item: song)
      redirect_to admin_demos_path, notice: t_context(".success", song: song), status: :see_other
    end

    # The groups are the same for all songs, because they get one permission.
    def groups
      before = SongDemo.groups.ordered.pluck(:name)
      SongDemo.open_to(Group.active.where(id: params[:group_ids]).to_a)
      after = SongDemo.groups.ordered.pluck(:name)
      AccessEvent.record("demo_groups", by: current_user, groups: after.join(", ").presence || "none") if after != before
      redirect_to admin_demos_path, notice: t_context(".success"), status: :see_other
    end

    private

    def set_demo
      @demo = SongDemo.find(params[:id])
    end

    def save(action)
      @demo.assign_attributes(params.require(:demo).permit(:enabled, :note))
      @demo.track = chosen_song
      changed = @demo.changed?
      return show_form(@demo, status: :unprocessable_entity) unless @demo.save

      record(action) if changed
      redirect_to admin_demos_path, notice: t_context(".success", song: name), status: :see_other
    end

    def show_form(demo, status: :ok)
      @presenter = Admin::Demos::FormPresenter.new(demo: demo, user: current_user)
      render :form, status: status
    end

    # Only the administrator's own songs, or the one that is chosen already.
    def chosen_song
      id = params[:demo][:track_id].presence
      return if id.nil?
      return @demo.track if @demo.track_id.to_s == id

      SongDemo.songs_of(current_user).find_by(id: id)
    end

    def record(action)
      AccessEvent.record(action, by: current_user, item: name, state: @demo.enabled? ? "on" : "off")
    end

    def name
      @demo.track&.display_name || t("admin.demos.song_deleted")
    end
  end
end
