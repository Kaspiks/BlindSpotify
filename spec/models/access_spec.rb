# frozen_string_literal: true

require "rails_helper"

RSpec.describe Access do
  let(:user) { create(:user) }
  let(:group) { create(:group) }

  def can?(code, who: user, **) = described_class.for(who.reload).can?(code, **)
  def decision(code, who: user) = described_class.for(who.reload).decision(code)
  def permissions(*codes) = Permission.where(code: codes)

  describe "without anything set up for a person" do
    it "allows what the default role allows and gives the reason" do
      expect(can?("playlists.play")).to be(true)
      expect(decision("playlists.play").sources.map(&:kind)).to eq([:default_role])
    end

    it "keeps Spotify import, stems and running groups for those who were given them" do
      allow(SongServer::Client).to receive(:configured?).and_return(true)

      expect(can?("playlists.import_deezer")).to be(true)
      %w[playlists.import_spotify playlists.download_stems users.invite].each { |code| expect(can?(code)).to be(false), code }
    end

    it "refuses names it does not know" do
      expect(decision("made.up").reason).to eq(:unknown)
    end

    it "lets visitors use ArUco cards and nothing else" do
      visitor = described_class.for(nil)
      allowed = Access::Registry.permissions.keys.select { |code| visitor.can?(code) }

      expect(allowed).to eq(["aruco.access"])
    end
  end

  describe "roles" do
    it "follows a change of the role at once" do
      role = create(:role, permissions: permissions("games.play"))
      user.update!(role: role)
      expect([can?("games.play"), can?("playlists.play")]).to eq([true, false])

      role.update!(permissions: permissions("playlists.play"))
      expect([can?("games.play"), can?("playlists.play")]).to eq([false, true])
    end

    it "counts a role inside a group only in that group" do
      leader = Role.find_by!(name: "group leader")
      create(:group_membership, group: group, user: user, role: leader)
      other = create(:group_membership, user: user).group

      expect(can?("users.invite", group: group)).to be(true)
      expect(can?("users.invite", group: other)).to be(false)
      expect(can?("users.invite", group: create(:group))).to be(false)
    end

    it "has one default role and one default tier, always" do
      [Role, Tier].each do |model|
        first = model.default
        expect(first.destroy).to be(false)
        expect(first.reload.update(is_default: false)).to be(false)
        second = create(model.name.downcase.to_sym, is_default: true)
        expect(model.where(is_default: true)).to eq([second])
      end
    end
  end

  describe "tiers" do
    let(:small) { create(:tier, permissions: permissions("playlists.play")) }

    it "takes away what the tier leaves out, whoever allows it" do
      user.update!(tier: small)
      create(:group_membership, group: group, user: user)
      group.update_effects("tv_mode.access" => "allow")

      expect(can?("playlists.play")).to be(true)
      expect(decision("tv_mode.access").reason).to eq(:not_in_tier)
    end

    it "gives nothing by itself" do
      user.update!(role: create(:role))

      expect(decision("games.play").reason).to eq(:not_given)
    end

    it "can be passed by a group that says so" do
      user.update!(tier: small)
      create(:group_membership, group: group, user: user)
      group.update_effects("tv_mode.access" => "override")

      expect(decision("tv_mode.access")).to have_attributes(allowed: true, reason: :outside_tier)
    end

    it "reaches everybody who has it when it changes" do
      user.update!(tier: small)
      expect(can?("tv_mode.access")).to be(false)

      small.update!(permissions: permissions("playlists.play", "tv_mode.access"))
      expect(can?("tv_mode.access")).to be(true)
    end

    it "falls back to the default tier when it ends" do
      user.update!(tier: small, tier_ends_at: 1.day.from_now)
      expect(can?("games.play")).to be(false)

      user.update!(tier_ends_at: 1.minute.ago)
      expect(can?("games.play")).to be(true)
    end

    it "limits amounts, but not for admins" do
      user.update!(tier: create(:tier, limits: { "own_playlists" => "1" }))
      access = described_class.for(user)
      expect(access.limit_reached?(:own_playlists)).to be(false)

      create(:playlist, user: user)
      expect(access.limit_reached?(:own_playlists)).to be(true)
      user.update!(admin: true)
      expect(described_class.for(user).limit(:own_playlists)).to be_nil
    end

    it "refuses limits that are no numbers or not known" do
      expect(build(:tier, limits: { own_playlists: "many" })).not_to be_valid
      expect(build(:tier, limits: { own_playlists: "-1" })).not_to be_valid
      expect(build(:tier, limits: { moon: 3 })).not_to be_valid
      expect(build(:tier, limits: { own_playlists: "" }).limits).to eq({})
    end
  end

  describe "blocks" do
    it "win over every role, group and tier" do
      allowing, blocking = create_list(:group, 2)
      [allowing, blocking].each { |one| create(:group_membership, group: one, user: user) }
      allowing.update_effects("playlists.play" => "override")
      user.update_effects("playlists.play" => "allow")
      blocking.update_effects("playlists.play" => "deny")

      expect(decision("playlists.play")).to have_attributes(allowed: false, reason: :blocked)
      expect(decision("playlists.play").sources.map(&:name)).to eq([blocking.name])
    end

    it "end when the person leaves the group or it is archived" do
      membership = create(:group_membership, group: group, user: user)
      group.update_effects("playlists.play" => "deny")
      expect(can?("playlists.play")).to be(false)

      group.update!(archived_at: Time.current)
      expect(can?("playlists.play")).to be(true)
      group.update!(archived_at: nil)
      membership.destroy!
      expect(can?("playlists.play")).to be(true)
    end

    it "do not stop admins; a suspension does" do
      user.update!(admin: true)
      user.update_effects("playlists.play" => "deny")
      expect(can?("playlists.play")).to be(true)

      user.update!(suspended_at: Time.current)
      expect(Access::Registry.permissions.keys.select { |code| can?(code) }).to be_empty
    end
  end

  it "never makes anybody an admin through a group" do
    everything = create(:role, permissions: Permission.all, for_groups: true)
    create(:group_membership, group: group, user: user, role: everything)
    Access::Registry.permissions.each_key { |code| group.update_effects(code => "override") }

    expect(user.reload).not_to be_admin
    expect(Access::Registry.permissions.keys.grep(/admin/)).to be_empty
  end

  describe "playlists" do
    let(:secret) { create(:playlist, :completed, shared: false) }

    def names(right, **) = described_class.for(user.reload).playlists(right, **)

    it "come together from every group and leave with it" do
      second = create(:playlist, :completed, shared: false)
      memberships = [secret, second].map { |item| create(:group_membership, user: user, group: create(:content_share, item: item).grantee) }
      expect(names(:view)).to contain_exactly(secret, second)

      memberships.first.destroy!
      expect(names(:view)).to contain_exactly(second)
    end

    it "are not there for people who were not given them" do
      expect(names(:play)).not_to include(secret)
    end

    it "keep seeing, playing and printing apart" do
      ContentShare.create!(grantee: user, item: secret, can_view: false, can_play: true, can_print: false)

      expect([names(:view), names(:play), names(:print)].map { |list| list.include?(secret) }).to eq([false, true, false])
    end

    it "stay closed when the group content is not in the tier" do
      create(:group_membership, user: user, group: create(:content_share, item: secret).grantee)
      user.update!(tier: create(:tier, permissions: permissions("playlists.view", "playlists.play")))

      expect(names(:view)).to be_empty
    end

    it "open to everybody are for rooms, not for the list of playlists" do
      open_one = create(:playlist, :completed)

      expect(names(:play)).to include(open_one)
      expect(names(:view)).not_to include(open_one)
    end
  end

  it "has a name and a reason in words for everything" do
    Access::Registry.permissions.each_value { |entry| expect([entry.name, entry.hint]).to all(be_present) }
    presenter = Admin::Users::ShowPresenter.new(user: user)

    expect(presenter.decisions.values.flatten(1).map { |_, answer| presenter.reason(answer) }).to all(be_present)
  end
end
