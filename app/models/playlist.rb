# frozen_string_literal: true

class Playlist < ApplicationRecord
  belongs_to :user
  belongs_to :genre, class_name: 'ClassificationValue', optional: true

  has_one_attached :qr_cards_pdf
  has_many_attached :source_files

  include ChangesAccess

  # Artist, title and year on the front of a printed card, with or without an ArUco marker.
  CARD_FRONTS = %w[info marker].freeze

  has_many :content_shares, as: :item, dependent: :destroy, inverse_of: :item
  validates :card_front, inclusion: { in: CARD_FRONTS }

  # Before the songs go: a deleted playlist must not leave the GPU running.
  before_destroy { @left_on_gpu = songs_on_gpu }
  after_destroy_commit { SongServerReleaseJob.perform_later(@left_on_gpu) if @left_on_gpu.any? }

  has_many :tracks, dependent: :destroy

  validates :name, presence: true
  validates :import_status, inclusion: { in: ->(_) { import_status_values } }
  validates :qr_status, inclusion: { in: ->(_) { qr_status_values } }

  scope :pending, -> { where(import_status: 'pending') }
  scope :importing, -> { where(import_status: 'importing') }
  scope :completed, -> { where(import_status: 'completed') }
  scope :failed, -> { where(import_status: 'failed') }

  IMPORT_STATUS_FALLBACK = %w[pending importing completed failed].freeze
  QR_STATUS_FALLBACK = %w[pending generating completed failed].freeze

  def self.import_status_values
    values = ClassificationValues::ImportStatus.ordered.pluck(:value)
    values.presence || IMPORT_STATUS_FALLBACK
  end

  def self.qr_status_values
    values = ClassificationValues::QrStatus.ordered.pluck(:value)
    values.presence || QR_STATUS_FALLBACK
  end

  searchable_text_column :name

  sortable_by(
    columns: [:name, :tracks_count, :created_at],
    defaults: { column: :created_at, direction: :desc }
  )

  def import_progress_percentage
    return 0 if tracks_to_import.zero?
    return 100 if import_status == 'completed'

    ((imported_tracks_count.to_f / tracks_to_import) * 100).round
  end

  # tracks_count is what is stored so far; song server imports know the real total.
  def tracks_to_import
    song_server? ? import_total.to_i : tracks_count
  end

  def pending?
    import_status == 'pending'
  end

  def importing?
    import_status == 'importing'
  end

  def completed?
    import_status == 'completed'
  end

  def failed?
    import_status == 'failed'
  end

  # The Spotify list was read, but none of its songs were in the library or among the uploads.
  def nothing_matched?
    full_song_import? && import_total.to_i.positive? && import_manifest.nil? && import_error.present?
  end

  def start_import!
    update!(import_status: 'importing', import_error: nil)
  end

  def complete_import!
    update!(import_status: 'completed', imported_tracks_count: tracks.count)
  end

  def fail_import!(error_message)
    update!(import_status: 'failed', import_error: error_message)
  end

  def increment_imported_count!
    increment!(:imported_tracks_count)
  end

  # Allow for downloading and mixing a full set of lossless stems.
  SONG_SERVER_TIMEOUT = 10.minutes

  def spotify?
    spotify_url.present?
  end

  def song_server?
    spotify? || full_song_import?
  end

  def song_server_running?
    song_server_run.present? && song_server_seen_at.present? && song_server_seen_at > SONG_SERVER_TIMEOUT.ago
  end

  # The run was lost, usually because the app restarted.
  def song_server_stalled?
    song_server_run.present? && !song_server_running?
  end

  def stems_counts
    @stems_counts ||= tracks.reorder(nil).group(:stems_status).count.tap { |counts| counts.default = 0 }
  end

  # Songs that are, or can be, split.
  def stems_total
    stems_counts.values_at("waiting", "splitting", "ready", "failed").sum
  end

  def start_splitting!
    source = full_song_import? ? :full_song_attachment : :excerpt_attachment
    tracks.where(stems_status: %w[none failed]).joins(source).update_all(stems_status: "waiting", stems_error: nil)
    update!(stems_enabled: true)
    SongServerJob.start(self)
  end

  def stop_splitting!
    jobs = songs_on_gpu
    tracks.where(stems_status: %w[waiting splitting]).update_all(stems_status: "none", stems_job: nil)
    update!(song_server_run: nil, stems_enabled: false)
    SongServerReleaseJob.perform_later(jobs) if jobs.any?
  end

  def songs_on_gpu
    tracks.where(stems_status: "splitting").where.not(stems_job: nil).pluck(:stems_job)
  end

  # QR generation state machine
  def qr_pending?
    qr_status == 'pending'
  end

  def qr_generating?
    qr_status == 'generating'
  end

  def qr_completed?
    qr_status == 'completed'
  end

  def qr_failed?
    qr_status == 'failed'
  end

  def start_qr_generation!
    update!(qr_status: 'generating', qr_error: nil, qr_generated_count: 0)
  end

  def complete_qr_generation!
    update!(qr_status: 'completed', qr_generated_count: tracks.count)
  end

  def fail_qr_generation!(error_message)
    update!(qr_status: 'failed', qr_error: error_message)
  end

  def increment_qr_generated_count!
    increment!(:qr_generated_count)
  end

  def qr_progress_percentage
    return 0 if tracks_count.zero?
    return 100 if qr_status == 'completed'

    ((qr_generated_count.to_f / tracks_count) * 100).round
  end

  def can_generate_qr_codes?
    completed? && tracks.any?
  end

  # The canonical link to a public Spotify playlist or album, or nil.
  def self.extract_spotify_url(input)
    match = input.to_s.strip.match(%r{\A(?:https?://open\.spotify\.com/(?:intl-[a-z-]+/)?|spotify:)(playlist|album)[/:]([A-Za-z0-9]{22})(?:[?#].*)?\z})
    match && "https://open.spotify.com/#{match[1]}/#{match[2]}"
  end

  # Extract Deezer playlist ID from URL or ID string
  def self.extract_deezer_id(input)
    return nil if input.blank?

    # Handle full URLs like https://www.deezer.com/playlist/1234567890
    if input.include?('deezer.com')
      match = input.match(%r{/playlist/(\d+)})
      return match[1] if match
    end

    # Handle just the ID
    input.strip if input.match?(/^\d+$/)
  end
end

# == Schema Information
#
# Table name: playlists
#
#  id                                                                                        :bigint           not null, primary key
#  card_front(Front of the printed cards: info, or marker for only an ArUco marker)          :string           default("info"), not null
#  deck_type(Deck type (e.g. static, dynamic))                                               :string           default("static")
#  deezer_url                                                                                :string
#  description                                                                               :text
#  full_song_import                                                                          :boolean          default(FALSE), not null
#  image_url                                                                                 :string
#  import_cursor(Songs of the import job handled so far)                                     :integer          default(0), not null
#  import_error                                                                              :text
#  import_manifest                                                                           :json
#  import_status                                                                             :string           default("pending"), not null
#  import_total(Songs in the Spotify playlist)                                               :integer
#  imported_tracks_count                                                                     :integer          default(0), not null
#  name                                                                                      :string           not null
#  qr_error                                                                                  :text
#  qr_generated_count                                                                        :integer          default(0), not null
#  qr_status                                                                                 :string           default("pending"), not null
#  shared(Everybody can play it, not only the owner and those it was shared with)            :boolean          default(TRUE), not null
#  song_server_error                                                                         :string
#  song_server_import(Import job id on the song server)                                      :string
#  song_server_run(Id of the current background run; a run that finds another id here stops) :string
#  song_server_seen_at(Last time the run did something, to notice one lost in a restart)     :datetime
#  spotify_url                                                                               :string
#  stems_enabled(Split songs into stems after a Spotify import)                              :boolean          default(FALSE), not null
#  tracks_count                                                                              :integer          default(0), not null
#  created_at                                                                                :datetime         not null
#  updated_at                                                                                :datetime         not null
#  deezer_id                                                                                 :string
#  genre_id                                                                                  :bigint
#  user_id                                                                                   :bigint           not null
#
# Indexes
#
#  index_playlists_on_deezer_id      (deezer_id)
#  index_playlists_on_genre_id       (genre_id)
#  index_playlists_on_import_status  (import_status)
#  index_playlists_on_qr_status      (qr_status)
#  index_playlists_on_user_id        (user_id)
#
# Foreign Keys
#
#  fk_rails_...  (genre_id => classification_values.id)
#  fk_rails_...  (user_id => users.id)
#
