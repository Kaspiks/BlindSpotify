# frozen_string_literal: true

module Admin
  module Demos
    class FormPresenter < ApplicationPresenter
      attr_reader :demo

      def initialize(demo:, user:)
        super()
        @demo = demo
        @user = user
      end

      def page_title = t_context(demo.persisted? ? ".edit_title" : ".new_title")

      def songs?
        songs.any?
      end

      # { "Playlist" => [["Artist - Title", 12], …] }, without those of other demos, and always with the one chosen now.
      def songs
        @songs ||= SongDemo.songs_of(@user).where.not(id: SongDemo.where.not(id: demo.id).where.not(track_id: nil).select(:track_id))
                           .or(Track.where(id: demo.track_id).joins(:playlist))
                           .includes(:playlist).order("playlists.name", :artist_name, :title)
                           .group_by { |track| track.playlist.name }
                           .transform_values { |tracks| tracks.map { |track| [track.display_name, track.id] } }
      end

      def part_names
        demo.parts.map { |part| t_context(".parts.#{part[:part] || part[:name]}") }.to_sentence
      end
    end
  end
end
