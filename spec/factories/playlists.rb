# frozen_string_literal: true

FactoryBot.define do
  factory :playlist do
    user
    sequence(:name) { |n| "Playlist #{n}" }
    import_status { 'pending' }
    tracks_count { 0 }
    imported_tracks_count { 0 }

    trait :with_deezer do
      deezer_id { "123456789" }
      deezer_url { "https://www.deezer.com/playlist/123456789" }
    end

    trait :importing do
      import_status { 'importing' }
      tracks_count { 20 }
      imported_tracks_count { 5 }
    end

    trait :completed do
      import_status { 'completed' }
      tracks_count { 20 }
      imported_tracks_count { 20 }
    end

    trait :failed do
      import_status { 'failed' }
      import_error { "Failed to connect to Deezer API" }
    end

    trait :with_genre do
      genre { ClassificationValue.for_classification("genre").first || association(:classification_value) }
    end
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
