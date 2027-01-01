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

  desc "Remove silent parts from songs imported before the import left them out (LIST=1 only shows them)"
  task silent_parts: :environment do
    Track.joins(:full_layers_attachments).distinct.find_each do |track|
      Dir.mktmpdir do |dir|
        files = track.full_layers.index_by { |file| file.filename.base }
        paths = files.to_h do |name, file|
          path = File.join(dir, file.filename.to_s)
          File.binwrite(path, file.download)
          [name, path]
        end
        silent = files.except(*SongServer::Audio.heard(paths).keys)
        next if silent.empty?

        puts "#{track.display_name}: #{silent.keys.map { |name| name.delete_prefix('part-') }.join(', ')}"
        silent.each_value(&:purge) unless ENV["LIST"]
      end
    end
  end
end
