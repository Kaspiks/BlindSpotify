# Spotify imports, audphyo and the phone mixer

## Import a playlist

1. As an admin, open [Import from Spotify](http://localhost:3024/playlists/new?source=spotify) and paste a public Spotify playlist or album link. The regular Deezer form stays separate.
2. BeatDrop reads up to 100 Spotify tracks. It reuses existing stems in your playlists or mounted audphyo library, then checks the files you upload and finally the relay's recording folder. Only new recordings cost GPU time.
3. For missing songs, add recordings with artist and title tags or filenames like `Artist - Title.flac`. The form accepts MP3, FLAC, WAV, M4A, MP4 and WebM files up to 12 minutes each, with up to 50 files and 500 MB per import. The playlist page lists the songs left out; **Add recordings** opens the form with the same link, and songs already split are reused.
4. The app sends matched uploads to the relay as stereo FLAC. The first job can take several minutes to start a paid Colab runtime. The playlist page shows progress and offers **Continue** if the worker has stalled. Press **Stems** on a song to save individual parts as the admin who owns the playlist.

Only supply recordings you can share. BeatDrop stores the full audio, raw stems and game mixes in Active Storage. On the configured relay, anyone with the shared Google Drive link can access the stems. Removing a relay job or deleting the BeatDrop playlist leaves that Drive copy in place.

### Audphyo playlist jobs

The [local relay patch](../deploy/audphyo/library-import.patch) adds a recording source to Audphyo's existing playlist worker. It is included in the sibling Audphyo checkout. Until the running relay advertises `library_import` in its health response, Hitster continues to read the public Spotify embed and use local packages and uploads.

With the update installed, place MP3s you can share in the relay's `/data/recordings/<Hitster user ID>/` folder, on the same filesystem as `/data/imports`. Use Audphyo's exported filenames, such as `Artist - Title.mp3`. Treat anyone with the shared relay token as trusted. The folder number keeps app accounts separate but anyone with that token can request a folder.

Hitster posts the Spotify URL, a 100-track limit and the account ID to `/import`. The worker matches existing recordings without searching YouTube. Hitster polls the job, retrieves the full MP3s, checks duration and releases the temporary job. Files in the recording folder remain in place. Run `python3 -B deploy/audphyo/test_library_import.py` for an offline check.

## Play

Choose **Listening time per song** when starting a solo game or creating a room. The default 30 seconds uses a highlight. The 10, 15, 45, 60, 90 and 120 second choices and **Whole song** start at the beginning. QR previews stay short.

In TV mode, each player can play **one card per round** during guessing. For Spotify and local audphyo tracks with separate stems, the cards depend on whose turn it is.

- **Opponents** can choose **Remove a stem** to mute one recording, such as a kick or backing vocals. **Instrumental only** removes both Vocals and Keys, including the Other stem that can contain vocal bleed. The Solos, Boosts and Effects tabs offer more tricks. Adjust the strength of a boost or the song speed before playing the card. The round timer stays fixed.
- **The guesser** can use **Add a stem** to bring back one missing recording or **Original mix** to undo all changes. For example, after Instrumental, adding the lead vocal leaves backing vocals, piano and Other muted.

Selecting a stem changes only the pending choice. Confirm the card to change what everyone hears on the TV.

## Connect the development app

Run these commands from the BeatDrop checkout with SSH access to `riga-travel` and the existing relay installed.

```sh
bin/connect-audphyo
docker compose up -d --no-deps web
docker compose exec -T web bundle exec rails db:migrate
npm ci
npm run build
```

The helper verifies the token and writes `SONG_SERVER_URL` and `SONG_SERVER_TOKEN` to the private, ignored `.env`. It also detects `../audphyo/library`. Compose mounts that directory read-only. Repeat the first two commands after the quick tunnel changes. Keep the token on the server. A separate worker needs the same environment, access to the same storage, ffmpeg and ffprobe.

Songs imported before covers were looked up get their covers, albums and years with `docker compose exec web bin/rails songs:details`.

## GPU time

The relay uses the four existing models at `best` quality. Separation runs on one song at a time. The [performance patch](../deploy/audphyo/stem-performance.patch) lets Colab start the next song while a separate worker uploads the previous song to Drive. The upload queue holds at most one waiting song. A job stays active until its uploads finish or fail.

- Hitster hands over the next song before storing finished stems. It downloads up to three stems at once and runs up to two audio encoders per song. The original lossless FLACs are preserved.
- The relay checks up to three saved Drive files at once before reusing a recording. Missing or trashed stems trigger a new separation. A temporary Drive failure returns a retryable error so a timeout alone cannot start a second paid separation.
- When every stem of the final songs is in Drive, Hitster asks the relay to stop the GPU before downloading. If Drive fails, Hitster downloads the stems from the running session before releasing it.
- **Stop**, or deleting the playlist, releases that playlist's jobs. The relay checks for other clients before it shuts down. Its idle timer provides a fallback.

Run these checks without a GPU from the Hitster checkout with Audphyo beside it.

```sh
python3 -B deploy/audphyo/test_stop_if_idle.py
python3 -B deploy/audphyo/test_stem_performance.py
python3 -B deploy/audphyo/test_tunnel_readiness.py
python3 -B deploy/audphyo/test_library_import.py
docker compose exec -T test bundle exec rspec spec/requests/full_song_imports_spec.rb spec/requests/song_server_spec.rb spec/services/song_server
```

## Riga deployment

The performance changes are deployed to `riga-travel`. Production keeps the original playlist importer. The local library import changes remain separate. The sibling checkout's `deploy.sh` copies the entire importer and relay, so it would replace the production import behavior.

The [Colab startup patch](../deploy/audphyo/tunnel-readiness.patch) applies separately to `relay/colab_setup.py`. It starts the runtime tunnel while the models load and verifies that the public address serves the GPU's health response. If the check fails, the script can renew the tunnel within the existing session. The relay reads this script each time it starts a runtime.

For a performance-only deployment from the earlier idle-shutdown version, apply `stem-performance.patch` to a staging directory with `server.py` and `relay/relay.py` from production. Deploy only those two files to the relay and `audio.rb`, `stem_pack.rb` and `stem_work.rb` to Hitster. Verify the SHA-256 of `playlist_import.py` on the host and in the active container before and after deployment. The original digest is `2e15afa2183b8fdddf6bf07c4f50c834217ca74f035b6b032417dac6bde5dd1c`.

Restarting the shared relay changes its public tunnel URL. Verify the new tunnel, update Hitster's production `SONG_SERVER_URL`, and recreate the web container. Refresh the laptop with `bin/connect-audphyo` and update other Audphyo clients with the new address.
