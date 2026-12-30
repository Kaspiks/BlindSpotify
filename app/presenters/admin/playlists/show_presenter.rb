# frozen_string_literal: true

module Admin
  module Playlists
    class ShowPresenter < ::ShowPresenter
      attr_reader :tracks

      def initialize(playlist:, tracks:)
        super(object: playlist, decorator: false)
        @tracks = tracks
      end

      def page_title
        playlist.name
      end

      # Every song, also those without a year, for an AI to fill in and correct.
      def year_list
        ::Playlists::YearList.new(tracks).to_prompt if tracks.any?
      end

      def share_label
        t_context(".share_label")
      end

      def copied_label
        t_context(".copied_label")
      end

      def copy_button_label
        t_context(".copy_button_label")
      end

      def playlist
        object
      end

      def can_generate_qr_codes?
        playlist.can_generate_qr_codes?
      end

      def qr_completed?
        playlist.qr_completed?
      end

      def qr_generating?
        playlist.qr_generating?
      end

      def has_image?
        playlist.image_url.present?
      end

      def has_genre?
        playlist.genre.present?
      end

      def genre_name
        playlist.genre&.value
      end

      def owner_name
        playlist.user.display_name
      end

      def tracks_count_text
        ActionController::Base.helpers.pluralize(playlist.tracks_count, "song")
      end
    end
  end
end
