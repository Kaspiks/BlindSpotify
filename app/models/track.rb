# frozen_string_literal: true

class Track < ApplicationRecord
  belongs_to :playlist, counter_cache: true

  has_many :stems, class_name: "TrackStem", dependent: :destroy
  has_one_attached :full_song
  has_many_attached :full_layers
  has_one_attached :qr_code_image
  # Only the clip and its mixed layers are served to players.
  has_one_attached :clip
  has_one_attached :excerpt
  has_many_attached :layers

  STEMS_STATUSES = %w[none waiting splitting ready failed].freeze

  validates :deezer_id, presence: true, unless: -> { clip.attached? }
  validates :stems_status, inclusion: { in: STEMS_STATUSES }
  validates :title, presence: true
  validates :artist_name, presence: true
  validates :token, presence: true, uniqueness: true
  validates :position, presence: true

  before_validation :generate_token, on: :create

  scope :ordered, -> { order(:position, :id) }
  scope :with_qr, -> { where(qr_generated: true) }
  scope :without_qr, -> { where(qr_generated: false) }

  searchable_text_column :title
  searchable_text_column :artist_name

  PREVIEW_URL_CACHE_DURATION = 15.minutes
  ITUNES_PREVIEW_CACHE_DURATION = 24.hours

  def display_name
    "#{artist_name} - #{title}"
  end

  # Uses the clip wherever a Deezer preview would play. Unlike those, it never expires.
  def attach_clip(path)
    clip.attach(io: StringIO.new(File.binread(path)), filename: "clip.mp3", content_type: "audio/mpeg")
    play_clip
  end

  # The same recording, split before. The files are shared, not copied: Active Storage keeps one until nobody uses it.
  def share_sound_of(other)
    self.full_song = other.full_song.blob
    self.clip = other.clip.blob
    self.layers = other.layers.map(&:blob)
    self.full_layers = other.full_layers.map(&:blob)
    other.stems.includes(audio_attachment: :blob).each do |stem|
      stems.build(stem.slice(:name, :separator_model, :sample_rate)).audio = stem.audio.blob
    end
    assign_attributes(other.slice(:stems_status, :stems_warnings, :clip_start_seconds))
    play_clip
  end

  def play_clip
    generate_token
    self.preview_url = Rails.application.routes.url_helpers.track_preview_stream_path(token)
    self.preview_url_expires_at = 100.years.from_now
  end

  # paths: { "drums" => "/tmp/…/drums.mp3", … }
  def attach_layers(paths)
    self.layers = paths.map do |name, path|
      { io: StringIO.new(File.binread(path)), filename: "#{name}.mp3", content_type: "audio/mpeg" }
    end
  end

  def separation_source
    playlist.full_song_import? ? full_song : excerpt
  end

  def round_audio(seconds, name = nil)
    if name.present?
      return unless stems_status == "ready" && TrackStem::NAMES.include?(name)

      full_layers.find { |file| file.filename.base == "part-#{name}" }
    else
      file = seconds == SongServer::Audio::CLIP_SECONDS ? clip : full_song
      file if file.attached?
    end
  end

  def round_parts
    return {} unless stems_status == "ready"

    available = full_layers.map { |file| file.filename.base.delete_prefix("part-") }
    SongServer::Audio::LAYERS.transform_values { |parts| parts & available }.reject { |_, parts| parts.empty? }
  end

  def layer(name)
    layers.find { |file| file.filename.base == name }
  end

  def layer_names
    return [] unless stems_status == "ready"

    SongServer::Audio::LAYERS.keys & layers.map { |file| file.filename.base }
  end

  def fresh_preview_url
    return preview_url if preview_url_valid?

    refresh_preview_url!
  end

  def preview_url_valid?
    preview_url.present? &&
      preview_url_expires_at.present? &&
      preview_url_expires_at > Time.current
  end

  def refresh_preview_url!
    fresh_url, expires_at = fetch_preview_url_from_deezer_or_itunes

    update!(
      preview_url: fresh_url,
      preview_url_expires_at: expires_at
    )

    fresh_url
  end

  def fetch_preview_url_from_deezer_or_itunes
    track_data = Deezer::Client.new.track(deezer_id)
    deezer_preview = track_data["preview"]

    if deezer_preview.present?
      return [deezer_preview, PREVIEW_URL_CACHE_DURATION.from_now]
    end

    itunes_url = Itunes::SearchService.new.preview_url(artist: artist_name, title: title)
    if itunes_url.present?
      Rails.logger.info "[Track] Using iTunes fallback for #{id}: #{artist_name} - #{title}"
      return [itunes_url, ITUNES_PREVIEW_CACHE_DURATION.from_now]
    end

    [nil, nil]
  rescue Deezer::Client::NotFoundError, Deezer::Client::ApiError => e
    Rails.logger.warn "[Track] Deezer unavailable for #{id}, trying iTunes: #{e.message}"
    itunes_url = Itunes::SearchService.new.preview_url(artist: artist_name, title: title)
    if itunes_url.present?
      Rails.logger.info "[Track] Using iTunes fallback for #{id}: #{artist_name} - #{title}"
      return [itunes_url, ITUNES_PREVIEW_CACHE_DURATION.from_now]
    end
    [nil, nil]
  end

  def duration_formatted
    return nil unless duration_seconds

    minutes = duration_seconds / 60
    seconds = duration_seconds % 60
    format("%d:%02d", minutes, seconds)
  end

  # Spotify app deep link: explicit track/album URI, or search for "Artist Title".
  def spotify_app_open_uri
    return spotify_uri.strip if spotify_uri.present?

    q = "#{artist_name} #{title}".strip
    return nil if q.blank?

    encoded = ERB::Util.url_encode(q)
    "spotify:search:#{encoded}"
  end

  # Web fallback when the native app is missing or custom scheme is blocked.
  def spotify_web_open_url
    return external_web_url.strip if external_web_url.present?

    q = ERB::Util.url_encode("#{artist_name} #{title}".strip)
    "https://open.spotify.com/search/#{q}"
  end

  # JSON for playback coordinator (Capacitor + web).
  def playback_client_json(refresh_preview_path:)
    {
      id: id,
      token: token,
      title: title,
      artist_name: artist_name,
      preview_url: preview_url,
      preview_url_valid: preview_url_valid?,
      preview_refresh_url: refresh_preview_path,
      spotify_uri: spotify_uri,
      spotify_app_uri: spotify_app_open_uri,
      spotify_web_url: spotify_web_open_url,
      deezer_id: deezer_id,
      isrc: isrc
    }
  end

  def mark_qr_generated!
    update!(qr_generated: true)
  end

  private

  def generate_token
    self.token ||= SecureRandom.urlsafe_base64(8)
  end
end

# == Schema Information
#
# Table name: tracks
#
#  id                                                      :bigint           not null, primary key
#  album_cover_url                                         :string
#  album_name                                              :string
#  artist_name                                             :string           not null
#  clip_start_seconds                                      :integer
#  duration_seconds                                        :integer
#  external_web_url                                        :string
#  isrc(ISRC information for the track)                    :string
#  position                                                :integer          not null
#  preview_url                                             :string
#  preview_url_expires_at                                  :datetime
#  qr_code_digest                                          :string
#  qr_generated                                            :boolean          default(FALSE), not null
#  release_year                                            :integer
#  spotify_uri                                             :string
#  stems_error                                             :string
#  stems_job(Separation job id on the song server)         :string
#  stems_status(none, waiting, splitting, ready or failed) :string           default("none"), not null
#  stems_warnings                                          :text
#  title                                                   :string           not null
#  token                                                   :string           not null
#  created_at                                              :datetime         not null
#  updated_at                                              :datetime         not null
#  deezer_album_id                                         :string
#  deezer_id                                               :string
#  playlist_id                                             :bigint           not null
#
# Indexes
#
#  index_tracks_on_deezer_id                 (deezer_id)
#  index_tracks_on_playlist_id               (playlist_id)
#  index_tracks_on_playlist_id_and_position  (playlist_id,position)
#  index_tracks_on_token                     (token) UNIQUE
#
# Foreign Keys
#
#  fk_rails_...  (playlist_id => playlists.id)
#
