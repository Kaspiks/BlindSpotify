# frozen_string_literal: true

require "rails_helper"

RSpec.describe "The tester demos", type: :request do
  let(:admin) { create(:user, :admin) }
  let(:tester) { create(:user) }
  let(:group) { create(:group, name: "Testers") }
  let(:playlist) { create(:playlist, :completed, user: admin) }
  let(:track) { split(create(:track, playlist: playlist, title: "Paper Boats", artist_name: "The Harbour", release_year: 1994)) }
  let(:permission) { Permission.find_by!(code: "demo.play") }

  before { Access::Setup.call }

  def split(track, names: %w[kick bass vocals])
    track.full_layers.attach(names.map { |name| { io: StringIO.new("sound of #{name}"), filename: "part-#{name}.mp3", content_type: "audio/mpeg" } })
    track.update!(stems_status: "ready", clip_start_seconds: 42)
    track
  end

  def demo = SongDemo.first

  def another_demo(**more)
    SongDemo.create!(track: split(create(:track, playlist: playlist, title: "Glass Tram", artist_name: "Ninth Floor")), enabled: true, **more)
  end

  def open_demo
    SongDemo.create!(track: track, enabled: true, note: "Guess who")
    SongDemo.open_to([group])
    group.group_memberships.create!(user: tester)
  end

  it "asks a visitor to sign in and brings them back" do
    open_demo
    get demos_path
    expect(URI(response.location).path).to eq(new_user_session_path)
    post user_session_path, params: { user: { email: tester.email, password: tester.password } }
    expect(URI(response.location).path).to eq(demos_path)
  end

  it "opens for a member of a chosen group, without giving the song away" do
    open_demo
    sign_in tester
    get demos_path

    expect(response).to have_http_status(:ok)
    expect(response.body).to include("Guess who", demo_audio_path(demo, "kick"))
    expect(response.body).not_to include("Paper Boats")
    expect(response.body).not_to include("The Harbour")
    expect(response.body).not_to include(track.token)
  end

  it "plays the whole song, in pieces when the page asks for them" do
    open_demo
    sign_in tester
    get demo_audio_path(demo, "bass")
    expect(response.body).to eq("sound of bass")
    expect(response.headers["Cache-Control"]).to include("no-store")

    get demo_audio_path(demo, "bass"), headers: { "Range" => "bytes=0-4" }
    expect(response).to have_http_status(:partial_content)
    expect(response.body).to eq("sound")
    expect(response.headers).to include("Content-Range" => "bytes 0-4/13", "Cache-Control" => "private, no-store")
    get demo_audio_path(demo, "bass"), headers: { "Range" => "bytes=5-" }
    expect(response.body).to eq(" of bass")

    get demo_audio_path(demo, "guitar")
    expect(response).to have_http_status(:not_found)
  end

  it "tells the page how long the longest part is" do
    open_demo
    track.full_layers.attach(io: StringIO.new("s" * 16_000 * 61), filename: "part-guitar.mp3", content_type: "audio/mpeg")
    sign_in tester
    get demos_path
    expect(response.body).to include('data-seconds="61"')
  end

  it "names the song only for the version that is playing" do
    open_demo
    sign_in tester
    post demo_reveal_path(demo, version: demo.version)
    expect(response.parsed_body).to include("title" => "Paper Boats", "artist" => "The Harbour", "year" => 1994)

    version = demo.version
    demo.update!(track: split(create(:track, playlist: playlist)))
    post demo_reveal_path(demo, version: version)
    expect(response).to have_http_status(:conflict)
  end

  it "keeps everybody else out of the page, the sound and the answer" do
    open_demo
    sign_in create(:user)
    get demos_path
    expect(response).to have_http_status(:forbidden)
    expect(response.body).to include("<h1 class=\"title-lg\">This demo is for testers</h1>", "Ask the person who sent you the link")
    get demo_audio_path(demo, "kick")
    expect(response).to have_http_status(:forbidden)
    get demo_audio_path(demo, "kick"), headers: { "Range" => "bytes=0-4" }
    expect(response).to have_http_status(:forbidden)
    post demo_reveal_path(demo, version: demo.version)
    expect(response).to have_http_status(:forbidden)
  end

  it "closes at once when the group loses it, the member leaves, the group is archived or the person is blocked" do
    open_demo
    sign_in tester
    allowed = -> { Access.forget; get(demos_path); response.status == 200 }
    expect(allowed.call).to be(true)

    SongDemo.open_to([])
    expect(allowed.call).to be(false)
    SongDemo.open_to([group])
    expect(allowed.call).to be(true)

    group.update!(archived_at: Time.current)
    expect(allowed.call).to be(false)
    group.update!(archived_at: nil)

    rule = tester.access_rules.create!(permission: permission, effect: "deny")
    expect(allowed.call).to be(false)
    rule.destroy!
    expect(allowed.call).to be(true)

    group.group_memberships.destroy_all
    expect(allowed.call).to be(false)
  end

  it "works without a subscription and gives nothing else" do
    open_demo
    Tier.default.update!(permissions: [])
    access = Access.new(tester.reload)

    expect(access.can?("demo.play")).to be(true)
    expect(access.can?("playlists.import_spotify")).to be(false)
    expect(access.playlists(:view)).to be_empty
    expect(access.playlist?(playlist, :play)).to be(false)
    sign_in tester
    get playlist_path(playlist)
    expect(response).not_to have_http_status(:ok)
  end

  it "shows that there is nothing to play while it is off, but lets an admin listen first" do
    open_demo
    demo.update!(enabled: false)
    sign_in tester
    get demos_path
    expect(response.body).to include("<h1 class=\"title-lg\">The demo is taking a break</h1>", "There is no song to try right now.")
    get demo_audio_path(demo, "kick")
    expect(response).to have_http_status(:not_found)

    sign_in admin
    get demo_path(demo)
    expect(response.body).to include('data-role="demo"')
  end

  it "survives the song being deleted" do
    open_demo
    track.destroy!
    sign_in tester
    get demos_path
    expect(response.body).to include(I18n.t("demos.closed.off.title"))
  end

  describe "with several songs" do
    let!(:second) { open_demo && another_demo(note: "Harder") }

    before { sign_in tester }

    it "lets testers choose without naming the songs" do
      get demos_path
      expect(response.body).to include("Which song first?", "Song 1", "Song 2", "Guess who", "Harder", demo_path(demo), demo_path(second))
      expect(response.body).not_to match(/Paper Boats|The Harbour|Glass Tram|Ninth Floor/)

      get demo_path(second)
      expect(response.body).to include(demo_audio_path(second, "kick"), "data-more-url=\"#{demos_path}\"")
      post demo_reveal_path(second, version: second.version)
      expect(response.parsed_body).to include("title" => "Glass Tram")
    end

    it "goes straight to the song that is left, also from the address of a closed or deleted one" do
      second.update!(enabled: false)
      get demos_path
      expect(response.body).to include(demo_audio_path(demo, "kick"))
      expect(response.body).not_to include("data-more-url")

      get demo_path(second)
      expect(response).to redirect_to(demos_path)
      get demo_audio_path(second, "kick")
      expect(response).to have_http_status(:not_found)
      second.destroy!
      get demo_path(second)
      expect(response).to redirect_to(demos_path)
      get demo_audio_path(second, "kick")
      expect(response).to have_http_status(:not_found)
    end

    it "tells other people nothing, not even which ones there are" do
      sign_in create(:user)
      [demos_path, demo_path(second), demo_path(0), demo_audio_path(second, "kick"), demo_audio_path(0, "kick")].each do |path|
        get path
        expect(response).to have_http_status(:forbidden)
      end
    end

    it "brings a tester back to one song after signing in" do
      sign_out tester
      get demo_path(second)
      post user_session_path, params: { user: { email: tester.email, password: tester.password } }
      expect(URI(response.location).path).to eq(demo_path(second))
    end
  end

  describe "setting them up" do
    before { sign_in admin }

    it "adds a song, changes it and writes it down" do
      track
      get admin_demos_path
      expect(response.body).to include("No demos yet")
      get new_admin_demo_path
      expect(response.body).to include("Paper Boats")

      post admin_demos_path, params: { demo: { track_id: track.id, enabled: "1", note: "Hello" } }
      expect(response).to redirect_to(admin_demos_path)
      expect(demo).to have_attributes(track: track, enabled: true, note: "Hello")
      get admin_demos_path
      expect(response.body).to include("The Harbour - Paper Boats", "One demo is on. Nobody is in the groups you chose yet.")

      get edit_admin_demo_path(demo)
      expect(response.body).to include("kick, bass, and vocals")
      patch admin_demo_path(demo), params: { demo: { track_id: track.id, enabled: "0", note: "" } }
      expect(demo).to have_attributes(enabled: false, note: "")
      expect(AccessEvent.order(:id).pluck(:action)).to eq(%w[demo_added demo_edited])
      get admin_access_events_path
      expect(response.body).to include("changed the tester demo The Harbour - Paper Boats (off)")
    end

    it "closes and opens one from the list, and leaves the others alone" do
      open_demo
      other = another_demo
      patch switch_admin_demo_path(demo), params: { enabled: "0" }
      expect(response).to redirect_to(admin_demos_path)
      expect([demo.enabled?, other.reload.enabled?]).to eq([false, true])
      expect { patch switch_admin_demo_path(demo), params: { enabled: "0" } }.not_to change(AccessEvent, :count)
      patch switch_admin_demo_path(demo), params: { enabled: "1" }
      expect(demo).to be_enabled
    end

    it "deletes one and keeps its song" do
      open_demo
      delete admin_demo_path(demo)
      expect(response).to redirect_to(admin_demos_path)
      expect(SongDemo.count).to eq(0)
      expect(Track.exists?(track.id)).to be(true)
      expect(track.reload.full_layers.size).to eq(3)
      expect(AccessEvent.last).to have_attributes(action: "demo_deleted", details: include("item" => "The Harbour - Paper Boats"))
    end

    it "shows one whose song is gone, does not open it, and can delete it" do
      open_demo
      demo.update!(enabled: false)
      track.destroy!
      get admin_demos_path
      expect(response.body).to include("A deleted song", "Song missing")
      patch switch_admin_demo_path(demo), params: { enabled: "1" }
      expect(flash[:alert]).to include("Song has to be chosen first")
      expect(demo).not_to be_enabled
      delete admin_demo_path(demo)
      expect(SongDemo.count).to eq(0)
    end

    it "chooses the groups for all of them" do
      friends = create(:group, name: "Friends")
      friends.access_rules.create!(permission: permission, effect: "allow")
      patch groups_admin_demos_path, params: { group_ids: [group.id] }
      expect(SongDemo.groups).to eq([group])
      expect(AccessEvent.last).to have_attributes(action: "demo_groups", details: include("groups" => "Testers"))
      patch groups_admin_demos_path
      expect(SongDemo.groups).to be_empty
    end

    it "refuses somebody else's song, a song without parts, a song that has a demo, and no song" do
      open_demo
      foreign = split(create(:track, playlist: create(:playlist, :completed)))
      whole = create(:track, playlist: playlist)
      [foreign.id, whole.id, track.id, ""].each do |id|
        post admin_demos_path, params: { demo: { track_id: id, enabled: "0" } }
        expect(response).to have_http_status(:unprocessable_entity)
      end
      expect(SongDemo.count).to eq(1)
    end
  end
end
