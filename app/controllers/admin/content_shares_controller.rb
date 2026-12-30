# frozen_string_literal: true

module Admin
  # What is shared with a group or a person. Used from the group, the person, the playlist and the deck.
  class ContentSharesController < BaseController
    before_action :set_share, except: :create

    def create
      grantee = find(params[:grantee], "Group" => Group, "User" => User)
      items = Array(params[:item]).filter_map { |item| find(item, "Playlist" => Playlist, "ArucoDeck" => ArucoDeck) }
      return back(alert: t_context(".nothing")) if grantee.nil? || items.empty?

      shares = items.map { |item| ContentShare.new(grantee: grantee, item: item, **rights) }.select(&:save)
      shares.each { |share| record("shared", share) }
      shares.any? ? back(notice: t_context(".success")) : back(alert: t_context(".failure"))
    end

    def update
      if @share.update(rights)
        record("share_changed", @share)
        back(notice: t_context(".success"))
      else
        back(alert: @share.errors.full_messages.to_sentence)
      end
    end

    def move
      @share.move(params[:step].to_i.clamp(-1, 1))
      back
    end

    def destroy
      @share.destroy!
      record("share_ended", @share)
      back(notice: t_context(".success"))
    end

    private

    def set_share
      @share = ContentShare.find(params[:id])
    end

    # "Group-12"
    def find(reference, models)
      type, id = reference.to_s.split("-", 2)
      models[type]&.find_by(id: id)
    end

    def rights
      ContentShare::RIGHTS.to_h { |right| [:"can_#{right}", params[right] == "1"] }
    end

    def record(action, share)
      grantee = share.grantee
      AccessEvent.record(action, by: current_user, item: share.item&.name, rights: ContentShare::RIGHTS.select { |right| share.allows?(right) },
                                 **(grantee.is_a?(Group) ? { group: grantee } : { user: grantee }))
    end

    def back(**)
      redirect_back_or_to(admin_root_path, status: :see_other, **)
    end
  end
end
