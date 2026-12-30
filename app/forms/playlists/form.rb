# frozen_string_literal: true

module Playlists
  class Form < ApplicationModelForm
    self.object_class_name = "Playlist"

    MAX_FILES = 50
    MAX_BYTES = 500.megabytes

    delegate :genre_id, :genre_id=, :name, :name=, :description, :description=, to: :object

    # A Deezer or Spotify playlist link, or a Deezer playlist ID.
    attr_accessor :playlist_url
    attr_accessor :split_stems
    attr_reader :source_files
    delegate :full_song_import?, to: :object

    validates :genre_id, presence: true
    validate :playlist_url_is_usable, unless: :full_song_import?
    validate :files_are_usable, if: :full_song_import?

    def create(attributes)
      self.playlist_url = attributes[:playlist_url].to_s.strip
      self.split_stems = ActiveModel::Type::Boolean.new.cast(attributes[:split_stems])
      @deezer_only = attributes[:import_source] == "deezer"
      @source_files = Array(attributes[:source_files]).compact_blank
      object.full_song_import = attributes[:full_song_import] == "1" || source_files.any?
      # Playlists made from somebody's own songs stay theirs.
      object.shared = !full_song_import?
      object.assign_attributes(attributes.slice(:name, :genre_id, :description))
      if full_song_import?
        object.spotify_url = Playlist.extract_spotify_url(playlist_url)
        return false unless valid?

        object.stems_enabled = true
        object.source_files = source_files.map do |file|
          { io: file.tempfile, filename: file.original_filename, content_type: "application/octet-stream",
            identify: false, metadata: { analyzed: true } }
        end
      else
        assign_source
      end

      # Set a temporary name if there is something to import (will be updated during import)
      object.name = I18n.t("forms.playlists.importing_name") if object.name.blank? && importable?

      if object.user.with_lock { within_limit? && save }
        schedule_import if importable?
        true
      else
        false
      end
    end

    def update(attributes)
      object.assign_attributes(attributes.slice(:name, :genre_id, :description))
      save
    end

    def available_genres
      ClassificationValue.for_classification("genres").ordered
    end

    def should_import?
      importable? && object.persisted?
    end

    private

    def importable?
      object.deezer_id.present? || object.song_server?
    end

    def within_limit?
      access = Access.for(object.user)
      return true unless access.limit_reached?(:own_playlists)

      errors.add(:base, :own_playlists, count: access.limit(:own_playlists))
      false
    end

    def policy
      PlaylistPolicy.new(object.user, object)
    end

    def files_are_usable
      return if object.persisted?

      if !policy.use_song_server?
        errors.add(:source_files, :unavailable)
      elsif !object.spotify?
        errors.add(:playlist_url, :spotify_invalid)
      elsif source_files.any? { |file| !supported_file?(file) }
        errors.add(:source_files, :unsupported)
      elsif source_files.size > MAX_FILES || source_files.sum(&:size) > MAX_BYTES
        errors.add(:source_files, :too_large)
      end
    end

    def supported_file?(file)
      file.is_a?(ActionDispatch::Http::UploadedFile) && file.size.positive? &&
        SongServer::SourceFile::FORMATS.key?(File.extname(file.original_filename.to_s).downcase)
    end

    def assign_source
      return if playlist_url.blank?

      if !@deezer_only && (spotify_url = Playlist.extract_spotify_url(playlist_url))
        object.assign_attributes(spotify_url: spotify_url, stems_enabled: !!split_stems)
      elsif (deezer_id = Playlist.extract_deezer_id(playlist_url))
        object.assign_attributes(deezer_url: playlist_url, deezer_id: deezer_id)
      end
    end

    def playlist_url_is_usable
      return if playlist_url.blank?

      if @deezer_only && !object.deezer_id
        errors.add(:playlist_url, :deezer_invalid)
      elsif !importable?
        errors.add(:playlist_url, :invalid)
      elsif object.spotify? && !policy.import_from_spotify?
        errors.add(:playlist_url, :spotify_unavailable)
      elsif object.deezer_id && !policy.import_from_deezer?
        errors.add(:playlist_url, :deezer_unavailable)
      end
    end

    def schedule_import
      object.song_server? ? SongServerJob.start(object) : PlaylistImportJob.perform_later(object.id)
    end
  end
end
