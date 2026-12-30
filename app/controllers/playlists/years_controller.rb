# frozen_string_literal: true

module Playlists
  # Years that are missing or wrong, set by the owner of the playlist. Timeline and Name the year need them.
  class YearsController < ApplicationController
    before_action :set_playlist

    def edit
      list_tracks
    end

    def update
      @typed = typed_years
      return fill_in if params[:fill]

      @wrong = @typed.reject { |_, year| year.blank? || YearList.year?(year) }
      if @wrong.any?
        list_tracks
        return render :edit, status: :unprocessable_entity
      end

      changed = save_years
      redirect_to playlist_path(@playlist), notice: t("playlists.years.saved", count: changed), status: :see_other
    end

    private

    def set_playlist
      @playlist = Access.for(current_user).playlists(:view).find(params[:playlist_id])
      authorize @playlist, :edit_years?
    end

    # Puts the pasted answer of an AI into the fields. Nothing is saved until the owner has looked at it.
    def fill_in
      list_tracks
      answer = YearList.new(@missing + @dated).read(params[:answer])
      @problem = answer.problem
      now = @playlist.tracks.pluck(:id, :release_year).to_h
      @filled = answer.years.reject { |id, year| now[id] == year }
      @filled.each { |id, year| @typed[id.to_s] = year.to_s }
      render :edit, status: :unprocessable_entity
    end

    # What needs filling in comes first.
    def list_tracks
      @missing, @dated = @playlist.tracks.ordered.partition { |track| track.release_year.nil? }
      @typed ||= {}
      @wrong ||= {}
      @filled ||= {}
    end

    def typed_years
      years = params[:years]
      return {} unless years.respond_to?(:permit)

      years.permit(*@playlist.tracks.ids.map(&:to_s)).to_h.transform_values { |year| year.to_s.strip }
    end

    # An empty field takes the year away, so the song is left out of the year games again.
    def save_years
      Track.transaction do
        @playlist.tracks.where(id: @typed.keys).count do |track|
          track.release_year = @typed[track.id.to_s].presence
          track.changed? && track.save!
        end
      end
    end
  end
end
