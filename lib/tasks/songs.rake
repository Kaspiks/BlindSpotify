# frozen_string_literal: true

namespace :songs do
  desc "Look up covers, albums and years for imported songs that have none"
  task details: :environment do
    songs = Track.joins(:playlist).where(playlists: { full_song_import: true }, album_cover_url: nil)
    playlists = songs.distinct.pluck(:playlist_id)
    puts "#{songs.count} songs without a cover"
    songs.find_each do |track|
      details = SongServer::SongDetailsService.call(
        title: track.title, artist: track.artist_name.split(",").first, duration: track.duration_seconds
      )
      track.update!(details.compact.except(:deezer_id, :deezer_album_id)) if details.any?
      puts "#{details[:album_cover_url] ? 'found  ' : 'nothing'} #{track.display_name}"
    end
    playlists.each { |id| Tracks::EnrichOriginalReleaseYearsJob.perform_now(id) }
  end
end
