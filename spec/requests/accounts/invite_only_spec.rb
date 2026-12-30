# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Invite only" do
  include ActiveSupport::Testing::TimeHelpers

  let(:admin) { create(:user, :admin) }
  let(:password) { "a-long-enough-one" }
  let(:link) { create(:group_invitation, group: nil, created_by: admin) }
  let(:newcomer) { User.find_by(email: "new@example.com") }

  before { host! "example.com" }

  def sign_up(email: "new@example.com")
    post user_registration_path, params: { user: { email: email, password: password, password_confirmation: password, name: "New", gender: "undisclosed" } }
  end

  def verify(user = newcomer)
    post finish_user_confirmation_path, params: { confirmation_token: user.confirmation_token, password: password }
  end

  def invited(invitation = link) = get(invitation_path(invitation.token))

  it "is on from the start, and also when the setting is missing or empty" do
    expect(Setting.invite_only?).to be(true)
    Setting.find_by!(key: "invite_only").update!(value: "")
    expect(Setting.invite_only?).to be(true)
    Setting.where(key: "invite_only").delete_all
    expect(Setting.invite_only?).to be(true)
  end

  it "keeps everybody without an invitation out" do
    get new_user_registration_path
    expect(response).to have_http_status(:forbidden)
    expect(response.body).to include(I18n.t("accounts.closed.title"))
    expect { sign_up }.not_to change(User, :count)
    expect(response).to have_http_status(:forbidden)
  end

  it "lets everybody in when it is off" do
    Setting.set("invite_only", false)
    get new_user_registration_path
    expect(response).to have_http_status(:ok)
    sign_up
    verify
    expect(newcomer.reload).to be_confirmed
  end

  it "still lets people with an account sign in" do
    user = create(:user, password: password)
    post user_session_path, params: { user: { email: user.email, password: password } }
    get games_path
    expect(response).to have_http_status(:ok)
  end

  it "lets somebody in with a general link, into no group" do
    invited
    expect(response.body).to include(I18n.t("invitations.show.general_title"))
    get new_user_registration_path
    expect(response).to have_http_status(:ok)
    sign_up
    expect(link.reload.uses_count).to eq(0)
    verify

    expect(response).to redirect_to(root_path)
    expect(newcomer.reload).to have_attributes(confirmed?: true, admin: false, role: nil, invitation_key: nil)
    expect(newcomer.groups).to be_empty
    expect(link.reload).to have_attributes(uses_count: 1, people: [newcomer])
    expect(AccessEvent.last).to have_attributes(action: "signed_up", user: newcomer)
    get games_path
    expect(response).to have_http_status(:ok)
  end

  it "lets somebody in with a link of a group, into that group" do
    invitation = create(:group_invitation, created_by: admin)
    invited(invitation)
    sign_up
    verify
    expect(response).to redirect_to(group_path(invitation.group))
    expect(flash[:notice]).to eq(I18n.t("invitations.results.joined", group: invitation.group.name))
    expect([invitation.group.member?(newcomer), invitation.reload.uses_count]).to eq([true, 1])
  end

  it "makes one account with a link for one person, however many sign up with it" do
    link.update!(max_uses: 1)
    %w[new@example.com second@example.com].each do |email|
      reset!
      host! "example.com"
      invited
      sign_up(email: email)
    end
    verify
    reset!
    host! "example.com"
    second = User.find_by!(email: "second@example.com")
    verify(second)

    expect(response).to have_http_status(:forbidden)
    expect([newcomer.reload.confirmed?, second.reload.confirmed?, link.reload.uses_count]).to eq([true, false, 1])
  end

  it "cannot be passed with a forgotten password" do
    invited
    sign_up
    link.revoke!
    token = newcomer.send_reset_password_instructions
    put user_password_path, params: { user: { reset_password_token: token, password: "another-long-one", password_confirmation: "another-long-one" } }

    expect(newcomer.reload).not_to be_confirmed
    get games_path
    expect(response).to redirect_to(new_user_session_path)
  end

  it "verifies with a forgotten password while the invitation works" do
    invited
    sign_up
    token = newcomer.send_reset_password_instructions
    put user_password_path, params: { user: { reset_password_token: token, password: "another-long-one", password_confirmation: "another-long-one" } }

    expect([newcomer.reload.confirmed?, link.reload.uses_count]).to eq([true, 1])
  end

  it "stops with a link that was stopped, before and after signing up" do
    invited
    sign_up
    link.revoke!
    verify
    expect(response).to have_http_status(:forbidden)
    expect(response.body).to include(ERB::Util.html_escape(I18n.t("invitations.results.revoked")))
    expect(newcomer.reload).not_to be_confirmed

    get new_user_registration_path
    expect(response).to have_http_status(:forbidden)
  end

  it "takes a new invitation when the first one stopped" do
    invited
    sign_up
    link.revoke!
    second = create(:group_invitation, group: nil, created_by: admin)
    invited(second)
    sign_up
    verify(newcomer.reload)

    expect([newcomer.reload.confirmed?, second.reload.uses_count]).to eq([true, 1])
  end

  it "counts a link that ended after they signed up" do
    link.update!(expires_at: 1.hour.from_now)
    invited
    sign_up
    travel_to(2.hours.from_now) { verify }
    expect(newcomer.reload).to be_confirmed
  end

  it "only takes the address the invitation was made for" do
    link.update!(emails: ["new@example.com"])
    invited
    sign_up(email: "other@example.com")
    expect(response).to have_http_status(:unprocessable_content)
    expect(User.find_by(email: "other@example.com")).to be_nil
    sign_up(email: "New@Example.com")
    verify
    expect(newcomer.reload).to be_confirmed
  end

  it "does not use up a link for somebody who has an account" do
    sign_in create(:user)
    invited
    expect(response).to redirect_to(root_path)
    post invitation_path(link.token)
    expect(response).to redirect_to(root_path)
    expect(link.reload.uses_count).to eq(0)
  end

  it "keeps verifying a changed address of an old account" do
    user = create(:user, password: password)
    user.update!(email: "changed@example.com")
    verify(user)
    expect(user.reload.email).to eq("changed@example.com")
  end

  describe "who may invite" do
    let(:inviter) { create(:user) }

    def allow_inviting(user)
      user.access_rules.create!(permission: Permission.find_by!(code: "users.invite_new"), effect: "allow")
      Access.forget
    end

    it "is nobody without the permission" do
      sign_in inviter
      get invites_path
      expect(response).to redirect_to(root_path)
      expect { post invites_path }.not_to change(GroupInvitation, :count)
      get root_path
      expect(response.body).not_to include(invites_path)
    end

    it "is everybody with it, and their links end with it" do
      allow_inviting(inviter)
      sign_in inviter
      get root_path
      expect(response.body).to include(invites_path)
      post invites_path, params: { name: "Kitchen", once: "1", role_id: Role.last.id, group_id: create(:group).id }
      made = GroupInvitation.last
      expect(made).to have_attributes(general?: true, role: nil, max_uses: 1, created_by: inviter, expires_at: be < 8.days.from_now, usable?: true)
      get invites_path
      expect(response.body).to include(made.token)

      inviter.access_rules.destroy_all
      Access.forget
      expect(GroupInvitation.find(made.id).state).to eq(:revoked)
    end

    it "only stops their own links" do
      allow_inviting(inviter)
      sign_in inviter
      delete invite_path(link)
      expect(response).to have_http_status(:not_found)
      expect(link.reload).to be_usable
    end
  end

  describe "in the admin panel" do
    before { sign_in admin }

    it "makes general links and lists them" do
      get new_admin_invitation_path
      expect(response).to have_http_status(:ok)
      post admin_invitations_path, params: { group_invitation: { name: "Friends", max_uses: "5", emails: "" } }
      expect(response).to redirect_to(admin_invitations_path)
      expect(GroupInvitation.last).to have_attributes(general?: true, max_uses: 5)
      get admin_invitations_path(group_id: "none")
      expect(response.body).to include("Friends", I18n.t("admin.invitations.general"))
      post renew_admin_invitation_path(GroupInvitation.last)
      post revoke_admin_invitation_path(GroupInvitation.last)
      get admin_access_events_path
      expect(response.body).to include("stopped the link Friends to BlindJam")
    end

    it "shows what is wrong with a general link" do
      post admin_invitations_path, params: { group_invitation: { emails: "nonsense" } }
      expect(response).to have_http_status(:unprocessable_content)
    end

    it "switches it, and remembers who did" do
      patch admin_setting_path(Setting.find_by!(key: "invite_only")), params: { setting: { value: "false" } }
      expect(Setting.invite_only?).to be(false)
      expect(AccessEvent.last).to have_attributes(action: "invite_only_off", actor: admin)
    end
  end
end
