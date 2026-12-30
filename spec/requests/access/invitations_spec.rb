# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Invitation links" do
  let(:group) { create(:group) }
  let(:invitation) { create(:group_invitation, group: group) }
  let(:user) { create(:user) }

  def redeem(token = invitation.token) = post(invitation_path(token))

  it "joins the group and opens its playlists right away" do
    share = create(:content_share, grantee: group, item: create(:playlist, :completed, shared: false))
    sign_in user
    get invitation_path(invitation.token)
    expect(response).to have_http_status(:ok)
    expect(group.member?(user)).to be(false), "opening a link must not join"

    redeem
    expect(response).to redirect_to(group_path(group))
    get playlist_path(share.item)
    expect(response).to have_http_status(:ok)
    expect(AccessEvent.last).to have_attributes(action: "member_invited", user: user, group: group)
  end

  it "cannot be guessed or changed" do
    sign_in user
    key, signature = invitation.token.split("-")
    ["#{key}-#{"0" * 32}", "#{"A" * 16}-#{signature}", key, "", "nonsense"].compact_blank.each do |token|
      redeem(token)
      expect(response).to have_http_status(:unprocessable_entity)
    end
    expect(group.users).to be_empty
  end

  it "says nothing about the group when the link is wrong" do
    get invitation_path("#{invitation.key}-#{"0" * 32}")

    expect(response.body).not_to include(group.name)
    expect(response.headers).to include("Referrer-Policy" => "same-origin", "X-Robots-Tag" => "noindex")
  end

  it "keeps the link from other sites without breaking the forms opened from it" do
    get invitation_path(invitation.token)
    # With "no-referrer" browsers send forms with the origin "null", and nobody could sign up or join.
    expect(response.headers["Referrer-Policy"]).to eq("same-origin")
  end

  it "lets a newcomer sign up with forgery protection on, as in production" do
    ActionController::Base.allow_forgery_protection = true
    host! "example.com"
    get invitation_path(invitation.token)
    get new_user_registration_path
    form = Nokogiri::HTML(response.body).at_css("form.form")
    fields = { authenticity_token: form.at_css("[name=authenticity_token]")["value"],
               user: { email: "new@example.com", password: "a-long-enough-one", password_confirmation: "a-long-enough-one", name: "New", gender: "undisclosed" } }

    post user_registration_path, params: fields, headers: { "Origin" => "http://example.com" }
    expect(response).to redirect_to(check_email_path)
    expect(User.find_by(email: "new@example.com").invitation_key).to eq(invitation.key)
  ensure
    ActionController::Base.allow_forgery_protection = false
  end

  {
    revoked: ->(link) { link.revoke! },
    expired: ->(link) { link.update_columns(expires_at: 1.minute.ago) },
    used_up: ->(link) { link.update_columns(max_uses: 1, uses_count: 1) },
    closed: ->(link) { link.group.update!(joining: "closed") }
  }.each do |state, change|
    it "refuses a link that is #{state}" do
      change.call(invitation)
      sign_in user
      redeem

      expect(response).to have_http_status(:unprocessable_entity)
      expect(response.body).to include(ERB::Util.html_escape(I18n.t("invitations.results.#{state}")))
      expect(group.member?(user)).to be(false)
    end
  end

  it "stops with the archived group" do
    token = invitation.token
    group.update!(archived_at: Time.current)
    sign_in user
    redeem(token)

    expect(group.member?(user)).to be(false)
  end

  it "counts uses and stops after the last one" do
    invitation.update!(max_uses: 1)
    sign_in user
    redeem
    sign_in create(:user)
    redeem

    expect(response).to have_http_status(:unprocessable_entity)
    expect([group.users.count, invitation.reload.uses_count]).to eq([1, 1])
  end

  it "does not use up a place when somebody opens it twice" do
    sign_in user
    2.times { redeem }

    expect(invitation.reload.uses_count).to eq(1)
  end

  it "does not let somebody back in who was removed" do
    sign_in user
    redeem
    Groups::Members.remove(group.group_memberships.find_by!(user: user), by: nil)
    redeem

    expect(group.member?(user)).to be(false)
  end

  it "is only for the addresses it was made for" do
    invitation.update!(emails: ["Somebody@Example.com"])
    sign_in user
    redeem
    expect(group.member?(user)).to be(false)

    sign_in create(:user, email: "somebody@example.com")
    redeem
    expect(group.users.pluck(:email)).to eq(["somebody@example.com"])
  end

  it "does not count an address that was never verified" do
    unverified = create(:user, email: "x@example.com", confirmed_at: nil)
    invitation.update!(emails: ["x@example.com"])

    expect(invitation.for?(unverified)).to be(false)
    expect(Groups::RedeemInvitation.call(invitation, unverified).state).to eq(:unknown)
  end

  it "stops the old link when it is replaced" do
    old = invitation.token
    invitation.regenerate!

    expect(GroupInvitation.find_by_token(old)).to be_nil
    expect(GroupInvitation.find_by_token(invitation.token)).to eq(invitation)
  end

  it "waits while somebody signs in" do
    get invitation_path(invitation.token)
    post user_session_path, params: { user: { email: user.email, password: "password123" } }

    expect(response).to redirect_to(group_path(group))
    expect(group.member?(user)).to be(true)
  end

  it "waits while somebody makes an account and verifies it on another device" do
    get invitation_path(invitation.token)
    post user_registration_path, params: { user: { email: "new@example.com", password: "long-enough-1", password_confirmation: "long-enough-1", name: "New", gender: "undisclosed" } }
    newcomer = User.find_by!(email: "new@example.com")
    expect(group.member?(newcomer)).to be(false)

    newcomer.confirm
    reset!
    post user_session_path, params: { user: { email: "new@example.com", password: "long-enough-1" } }
    expect(group.member?(newcomer)).to be(true)
  end

  describe "made by a member" do
    let(:leader) { create(:user) }

    before { create(:group_membership, group: group, user: leader, role: Role.find_by!(name: "group leader")) }

    it "needs the permission in that group" do
      sign_in user
      create(:group_membership, group: group, user: user)
      post group_invitations_path(group)
      expect(GroupInvitation.count).to eq(0)

      sign_in leader
      post group_invitations_path(create(:group))
      expect(GroupInvitation.count).to eq(0)
      post group_invitations_path(group)
      expect(GroupInvitation.count).to eq(1)
    end

    it "cannot give a role or a longer life" do
      sign_in leader
      post group_invitations_path(group), params: { role_id: Role.last.id, group_invitation: { role_id: Role.last.id }, expires_at: 1.year.from_now, max_uses: 9999 }

      expect(GroupInvitation.last).to have_attributes(role: nil, created_by: leader, expires_at: be < 8.days.from_now)
    end

    it "stops when they may not invite any more" do
      link = create(:group_invitation, group: group, created_by: leader)
      expect(link).to be_usable
      Groups::Members.change_role(group.group_memberships.find_by!(user: leader), nil, by: nil)

      expect(GroupInvitation.find(link.id).state).to eq(:revoked)
    end

    it "stops with their account" do
      link = create(:group_invitation, group: group, created_by: leader)
      leader.destroy!

      expect(GroupInvitation.find(link.id).state).to eq(:revoked)
    end
  end
end
