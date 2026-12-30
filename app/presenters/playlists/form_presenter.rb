# frozen_string_literal: true

module Playlists
  class FormPresenter < ::FormPresenter
    delegate :available_genres, to: :form

    def page_title
      return I18n.t("song_server.files.title") if form.full_song_import?

      form.persisted? ? t_context(".edit_title") : t_context(".new_title")
    end

    def page_description
      form.full_song_import? ? I18n.t("song_server.files.description") : t_context(".description")
    end

    def submit_label
      form.persisted? ? t_context(".actions.update") : t_context(".actions.create")
    end

    def cancel_label
      t_context(".actions.cancel")
    end

    def playlist_url_hint
      t_context(".hints.playlist_url")
    end

    def spotify?
      policy.import_from_spotify?
    end

    def deezer?
      policy.import_from_deezer?
    end

    def policy
      PlaylistPolicy.new(form.object.user, form.object)
    end

    def genre_hint
      t_context(".hints.genre")
    end
  end
end
