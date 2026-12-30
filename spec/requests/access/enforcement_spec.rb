# frozen_string_literal: true

require "rails_helper"

RSpec.describe "What people may do" do
  let(:user) { create(:user) }
  let(:group) { create(:group) }

  def block(*codes) = user.update_effects(codes.to_h { |code| [code, "deny"] })

  def playlist(songs: 1, **)
    create(:playlist, :completed, shared: false, **).tap do |made|
      songs.times { |i| made.tracks.create!(title: "Song #{i}", artist_name: "Band", position: i + 1, deezer_id: i.to_s) }
    end
  end

  before { sign_in user }

  describe "playlists" do
    it "hides a playlist of a group from everybody else, whatever the address" do
      item = playlist
      create(:content_share, item: item)

      [playlist_path(item), cards_playlist_path(item)].each { |path| get(path) && expect(response).not_to(have_http_status(:ok), path) }
      post games_path, params: { game: { playlist_id: item.id } }
      post rooms_path, params: { rooms_form: { playlist_id: item.id } }
      expect([Game.count, Room.count]).to eq([0, 0])
    end

    it "opens and closes it with the membership" do
      item = playlist
      create(:content_share, grantee: group, item: item)
      membership = create(:group_membership, group: group, user: user)
      get playlist_path(item)
      expect(response).to have_http_status(:ok)
      get playlists_path
      expect(response.body).to include(item.name)

      membership.destroy!
      get playlist_path(item)
      expect(response).not_to have_http_status(:ok)
    end

    it "stops a running game when the playlist is taken away" do
      share = create(:content_share, grantee: user, item: playlist(songs: 2))
      post games_path, params: { game: { playlist_id: share.item_id } }
      game = Game.last
      get game_path(game)
      expect(response).to have_http_status(:ok)

      share.destroy!
      get game_path(game)
      expect(response).to have_http_status(:redirect)
    end

    it "lets only the owner delete, and only with the permission" do
      shared = create(:content_share, grantee: user, item: playlist).item
      own = playlist(user: user)
      delete playlist_path(shared)
      block("playlists.delete")
      delete playlist_path(own)

      expect(Playlist.where(id: [shared.id, own.id]).count).to eq(2)
    end
  end

  describe "importing" do
    let(:genre) { create(:classification_value, classification_item: ClassificationItem.find_or_create_by!(code: "genres") { |item| item.assign_attributes(name: "Genres") if item.respond_to?(:name=) }) }

    before { allow(SongServer::Client).to receive(:configured?).and_return(true) }

    def policy = PlaylistPolicy.new(User.find(user.id), Playlist.new(user: user)).tap { Access.forget }

    def ways = [policy.import_from_deezer?, policy.import_from_spotify?]

    it "keeps Deezer and Spotify apart" do
      expect(ways).to eq([true, false])

      user.update_effects("playlists.import_spotify" => "allow")
      expect(ways).to eq([true, true])
      user.update_effects("playlists.import_deezer" => "deny")
      expect(ways).to eq([false, true])
      user.update_effects("playlists.import_spotify" => "deny")
      expect(ways).to eq([false, false])
    end

    it "refuses the wrong source on the server, not only in the form" do
      post playlists_path, params: { playlists_form: { playlist_url: "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M", full_song_import: "1" } }
      block("playlists.import_deezer")
      user.update_effects("playlists.import_spotify" => "allow")
      post playlists_path, params: { playlists_form: { playlist_url: "https://www.deezer.com/playlist/908622995", import_source: "deezer" } }

      expect(Playlist.count).to eq(0)
    end

    it "shows only the way that is open" do
      block("playlists.import_deezer")
      get new_playlist_path
      expect(response).to have_http_status(:redirect)

      user.update_effects("playlists.import_spotify" => "allow")
      get new_playlist_path
      follow_redirect! if response.redirect?
      expect(response.body).to include("open.spotify.com")
      expect(response.body).not_to include("Deezer")
    end
  end

  describe "rooms" do
    before { create(:room).destroy! } # its factory also makes the states a room can have

    it "needs the permission for each way to play" do
      block("online_mode.access", "offline_mode.access")
      post rooms_path, params: { rooms_form: { playlist_id: "" } }
      expect(Room.count).to eq(0)

      user.update_effects("online_mode.access" => "", "offline_mode.access" => "", "tv_mode.access" => "deny")
      post rooms_path, params: { rooms_form: { playlist_id: "" } }
      room = Room.last
      get "/r/#{room.code}/tv"
      expect(response).not_to have_http_status(:ok)
    end

    it "keeps an offline room to its host" do
      block("online_mode.access")
      post rooms_path, params: { rooms_form: { playlist_id: "" }, offline: "1" }
      room = Room.last
      expect(room).to be_present

      sign_in create(:user)
      get "/r/#{room.code}/join"
      expect(response).to have_http_status(:redirect)
    end

    it "stops at the limit of the tier" do
      user.update!(tier: create(:tier, permissions: Permission.all, limits: { rooms_per_day: 1 }))
      2.times { post rooms_path, params: { rooms_form: { playlist_id: "" } } }

      expect(Room.count).to eq(1)
    end
  end

  describe "ArUco decks" do
    let(:deck) { create(:aruco_deck, shared: false).tap { |deck| deck.assign_playlist!(playlist(songs: 3)) } }

    def scan = get("/q/d/#{deck.id}/1")

    it "plays only for those it is shared with" do
      scan
      closed = [response.status, response.location]
      create(:content_share, grantee: user, item: deck)
      scan

      expect([response.status, response.location]).not_to eq(closed)
    end

    it "needs the permission to use ArUco cards" do
      create(:content_share, grantee: user, item: deck)
      block("aruco.access")
      scan

      expect(flash[:alert] || flash[:error]).to eq("Your account can't use ArUco cards.")
    end
  end

  describe "groups" do
    it "lets people into open groups only" do
      closed, invited, open = %w[closed invited open].map { |joining| create(:group, joining: joining) }
      [closed, invited, open].each { |one| post join_group_path(one) }

      expect(user.groups).to eq([open])
    end

    it "shows nothing of a group to people outside it" do
      get group_path(group)
      expect(response).to have_http_status(:redirect)
      expect(response.body).not_to include(group.name)
    end

    it "tells nobody who else is in the group, not even somebody who may invite people" do
      others = %w[Secretive Hidden].map { |name| create(:user, email: "#{name.downcase}@example.com") }
      others.each { |other| create(:group_membership, group: group, user: other) }
      mine = create(:group_membership, group: group, user: user)
      invitation = create(:group_invitation, group: group, created_by: others.first)

      [nil, Role.find_by!(name: "group leader")].each do |role|
        mine.update!(role: role)
        [group_path(group), groups_path, invitation_path(invitation.token)].each do |path|
          get path
          follow_redirect! if response.redirect?
          expect(response).to have_http_status(:ok)
          expect(response.body).not_to match(/secretive|hidden@|\d+ members?/i), path
        end
      end
    end
  end

  it "ends the visit of somebody who is suspended" do
    get playlists_path
    expect(response).to have_http_status(:ok)
    User.find(user.id).update!(suspended_at: Time.current)
    get playlists_path

    expect(URI(response.location).path).to eq(new_user_session_path)
  end

  describe "the data for the owner's assistant" do
    let(:token) { "t" * 40 }

    def ask(path, with: token) = get(path, headers: { "Authorization" => "Bearer #{with}" })

    around do |example|
      before = ENV.fetch("ACCESS_API_TOKEN", nil)
      ENV["ACCESS_API_TOKEN"] = token
      example.run
      ENV["ACCESS_API_TOKEN"] = before
    end

    it "is closed without the token, and gone when none is set" do
      %w[groups users user].each do |name|
        get "/api/access/#{name}"
        expect(response).to have_http_status(:unauthorized)
        ask "/api/access/#{name}", with: "wrong"
        expect(response).to have_http_status(:unauthorized)
      end
      ENV["ACCESS_API_TOKEN"] = "short"
      ask "/api/access/groups", with: "short"
      expect(response).to have_http_status(:not_found)
    end

    it "lists groups and people without links or passwords" do
      create(:group_membership, group: group, user: user)
      link = create(:group_invitation, group: group)
      create(:content_share, grantee: group)
      ask "/api/access/groups"
      expect(response.parsed_body["groups"].first).to include("name" => group.name, "members" => 1, "working_links" => 1)
      expect(response.body).not_to include(link.key)

      ask "/api/access/users?group=#{CGI.escape(group.name)}"
      expect(response.parsed_body["users"].pluck("email")).to eq([user.email])
      ask "/api/access/user?who=#{CGI.escape(user.email)}"
      expect(response.parsed_body["permissions"].find { |entry| entry["code"] == "playlists.play" }).to include("allowed" => true, "why" => "Allowed by the default role Player.")
      expect(response.body).not_to match(/password|token/)
      ask "/api/access/user?who=nobody"
      expect(response).to have_http_status(:not_found)
    end
  end
end
