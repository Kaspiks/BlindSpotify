# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Access management in the admin area" do
  let(:admin) { create(:user, :admin) }
  let(:group) { create(:group) }

  before { sign_in admin }

  it "makes, changes, copies, archives and deletes a group, and writes it down" do
    post admin_groups_path, params: { group: { name: "Friday", joining: "invited" }, effects: { "tv_mode.access" => "deny", "made.up" => "allow" } }
    made = Group.find_by!(name: "Friday")
    expect(made.effects).to eq("tv_mode.access" => "deny")
    create(:content_share, grantee: made)

    patch admin_group_path(made), params: { group: { name: "Saturday", joining: "open" }, effects: { "tv_mode.access" => "" } }
    expect(made.reload).to have_attributes(name: "Saturday", effects: {})
    post duplicate_admin_group_path(made)
    expect(Group.last).to have_attributes(name: "Copy of Saturday", joining: "open")
    expect(Group.last.content_shares.count).to eq(1)
    post archive_admin_group_path(made)
    expect(made.reload).to be_archived
    delete admin_group_path(made)

    expect(Group.exists?(made.id)).to be(false)
    expect(AccessEvent.pluck(:action)).to include("group_made", "group_changed", "group_rules", "group_archived", "group_deleted")
    get admin_access_events_path
    expect(response.body).to include("deleted the group Saturday")
  end

  it "adds people by address and says who has no account" do
    people = create_list(:user, 2)
    post admin_group_members_path(group), params: { emails: "#{people[0].email.upcase}, #{people[1].email}\nnobody@example.com" }

    expect(group.users).to match_array(people)
    expect(flash[:alert]).to include("nobody@example.com")
  end

  it "gives only roles that are made for groups" do
    member = create(:group_membership, group: group)
    patch admin_group_member_path(group, member), params: { role_id: Role.default.id }
    expect(member.reload.role).to be_nil

    patch admin_group_member_path(group, member), params: { role_id: Role.find_by!(name: "group leader").id }
    expect(member.reload.role.name).to eq("group leader")
  end

  it "shares playlists and decks, orders them and takes them back" do
    items = [create(:playlist, :completed), create(:aruco_deck)]
    items.each { |item| post admin_content_shares_path, params: { grantee: "Group-#{group.id}", item: "#{item.class.name}-#{item.id}", view: "1", play: "1" } }
    first, second = group.content_shares.to_a
    expect(first).to have_attributes(item: items[0], can_view: true, can_play: true, can_print: false)

    post move_admin_content_share_path(second, step: -1)
    expect(group.content_shares.reload.map(&:item)).to eq(items.reverse)
    patch admin_content_share_path(first), params: {}
    expect(first.reload.can_view).to be(true), "sharing nothing at all is refused"
    delete admin_content_share_path(first)
    expect(group.content_shares.count).to eq(1)
  end

  it "shares nothing but playlists and decks" do
    post admin_content_shares_path, params: { grantee: "Group-#{group.id}", item: "User-#{admin.id}", view: "1" }
    post admin_content_shares_path, params: { grantee: "Role-1", item: "Playlist-#{create(:playlist).id}", view: "1" }

    expect(ContentShare.count).to eq(0)
  end

  it "makes, stops and replaces links" do
    post admin_group_invitations_path(group), params: { group_invitation: { name: "Chat", max_uses: "5", expires_on: 3.days.from_now.to_date.iso8601, emails: "a@example.com, b@example.com" } }
    link = GroupInvitation.last
    expect(link).to have_attributes(max_uses: 5, emails: %w[a@example.com b@example.com], created_by: admin)
    get admin_group_path(group)
    expect(response.body).to include(link.token)

    post revoke_admin_invitation_path(link)
    expect(link.reload.state).to eq(:revoked)
    old = link.token
    post renew_admin_invitation_path(link)
    expect(link.reload).to be_usable
    expect(link.token).not_to eq(old)
    expect(AccessEvent.pluck(:details).to_s).not_to include(link.key)

    post admin_group_invitations_path(group), params: { group_invitation: { emails: "not an address" } }
    expect(response).to have_http_status(:unprocessable_entity)
  end

  it "makes a role and a tier, which count without a deploy" do
    post admin_roles_path, params: { role: { name: "host", permission_ids: Permission.where(code: "online_mode.access").ids } }
    post admin_tiers_path, params: { tier: { name: "Premium", permission_ids: Permission.where(code: %w[online_mode.access aruco.access]).ids, limits: { rooms_per_day: "4" } } }
    person = create(:user)
    patch admin_user_path(person), params: { user: { role_id: Role.find_by!(name: "host").id, tier_id: Tier.find_by!(name: "Premium").id, tier_ends_on: 1.month.from_now.to_date.iso8601, admin: "0" } }

    access = Access.for(person.reload)
    expect([access.can?("online_mode.access"), access.can?("aruco.access"), access.limit(:rooms_per_day)]).to eq([true, false, 4])
  end

  it "saves no ticks when something else in the form is wrong" do
    role = create(:role, permissions: Permission.where(code: "games.play"))
    patch admin_role_path(role), params: { role: { name: "", permission_ids: Permission.ids } }

    expect(role.reload.permissions.map(&:code)).to eq(["games.play"])
  end

  it "keeps a role or tier that somebody has" do
    role, tier = create(:role), create(:tier)
    create(:user, role: role, tier: tier)
    delete admin_role_path(role)
    delete admin_tier_path(tier)

    expect([Role.exists?(role.id), Tier.exists?(tier.id)]).to eq([true, true])
  end

  it "does not let admins lock themselves out" do
    patch admin_user_path(admin), params: { user: { admin: "0", role_id: "" } }
    patch admin_user_path(admin), params: { user: { suspended: "1", role_id: "" } }
    delete admin_user_path(admin)

    expect(admin.reload).to have_attributes(admin: true, suspended_at: nil)
  end

  it "shows why something is allowed or refused" do
    person = create(:user)
    create(:group_membership, group: group, user: person)
    group.update_effects("tv_mode.access" => "deny")
    get admin_user_path(person)

    expect(response.body).to include("Blocked by the group #{group.name}.", "Allowed by the default role Player.")
  end

  it "fills a playlist with songs of others, once each" do
    source = create(:playlist, :completed)
    songs = Array.new(2) { |i| source.tracks.create!(title: "Song #{i}", artist_name: "Band", position: i + 1, deezer_id: i.to_s) }
    post admin_playlists_path, params: { playlist: { name: "Mix", shared: "0" } }
    mix = Playlist.find_by!(name: "Mix")
    2.times { post admin_playlist_songs_path(mix), params: { track_ids: songs.map(&:id) } }
    expect(mix.tracks.ordered.map(&:title)).to eq(["Song 0", "Song 1"])
    expect(mix.tracks.map(&:token)).not_to include(*songs.map(&:token))

    post duplicate_admin_playlist_path(mix)
    expect(Playlist.last).to have_attributes(name: "Copy of Mix", shared: false, user: admin)
    delete admin_playlist_path(mix)
    expect(Playlist.exists?(mix.id)).to be(false)
  end

  it "keeps the choice of the card front" do
    list = create(:playlist, :completed)
    list.tracks.create!(title: "Ļoti garš nosaukums", artist_name: "Prāta Vētra", release_year: 2003, position: 1, deezer_id: "1")
    post generate_qr_codes_admin_playlist_path(list), params: { card_front: "marker" }
    expect(list.reload.card_front).to eq("marker")
    post generate_qr_codes_admin_playlist_path(list), params: { card_front: "marker_info" }
    expect(list.reload.card_front).to eq("marker")
  end
end
