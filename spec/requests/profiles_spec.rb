# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Profiles" do
  let(:about) { { name: "DJ Maya", gender: "woman", birth_year: "1991", country: "LV" } }
  let(:account) { { email: "maya.private@example.com", password: "a-long-enough-one", password_confirmation: "a-long-enough-one" } }

  before { host! "example.com" }

  def maya = User.find_by(email: account[:email])

  describe "signing up" do
    before { Setting.set("invite_only", false) }

    def sign_up(**changes)
      post user_registration_path, params: { user: account.merge(about, changes) }
    end

    it "asks for and keeps the details" do
      get new_user_registration_path
      expect(response.body).to include("Nickname", "Rather not say", "Year of birth", "Latvia", "Norway")
      sign_up
      expect(maya).to have_attributes(name: "DJ Maya", gender: "woman", birth_year: 1991, country: "LV")
    end

    it "needs a nickname and an answer about the gender, but not the rest" do
      sign_up(name: " ", gender: "")
      expect(response).to have_http_status(:unprocessable_content)
      expect(CGI.unescapeHTML(response.body)).to include("Nickname is missing", "Gender is missing")
      expect(maya).to be_nil
      sign_up(birth_year: "", country: "")
      expect(maya).to have_attributes(birth_year: nil, country: nil)
    end

    it "does not tell that an address is taken when something else is missing" do
      create(:user, email: account[:email])
      sign_up(gender: "")
      expect(response.body).not_to include("taken")
      expect(maya.gender).to be_nil
    end
  end

  describe "the profile page" do
    let(:user) { create(:user, name: nil, email: "maya.private@example.com") }

    it "is only for people who are signed in" do
      get profile_path
      expect(response).to redirect_to(new_user_session_path)
      patch profile_path, params: { user: about }
      expect(response).to redirect_to(new_user_session_path)
    end

    it "changes the nickname and the rest, and nothing else" do
      sign_in user
      get profile_path
      expect(response).to have_http_status(:ok)
      patch profile_path, params: { user: about.merge(admin: "1", email: "other@example.com", role_id: "1") }
      expect(response).to redirect_to(profile_path)
      expect(user.reload).to have_attributes(name: "DJ Maya", gender: "woman", birth_year: 1991, country: "LV", admin: false, email: "maya.private@example.com", role_id: nil)
      follow_redirect!
      expect(response.body).to include("DJ Maya", "Your profile is saved.")
    end

    it "refuses what does not fit and keeps the old nickname in the menu" do
      user.update!(name: "Old name")
      sign_in user
      { name: "a" * 31, gender: "x", birth_year: "1899", country: "ZZ" }.each do |field, value|
        patch profile_path, params: { user: about.merge(field => value) }
        expect(response).to have_http_status(:unprocessable_content), field.to_s
      end
      ["next year", (Date.current.year + 1).to_s, "19.5"].each do |year|
        patch profile_path, params: { user: about.merge(birth_year: year) }
        expect(response).to have_http_status(:unprocessable_content), year
      end
      patch profile_path, params: { user: about.merge(name: "me@example.com") }
      expect(Nokogiri::HTML(response.body).at_css(".menu-who-name").text).to eq("Old name")
      expect(user.reload.name).to eq("Old name")
    end

    it "cleans the nickname up, and does not take one that nobody can see" do
      sign_in user
      patch profile_path, params: { user: about.merge(name: "  DJ\u202E \n Maya\u200B ") }
      expect(user.reload.name).to eq("DJ Maya")
      patch profile_path, params: { user: about.merge(name: "\u200B \u2060") }
      expect(response).to have_http_status(:unprocessable_content)
    end
  end

  it "shows other players the nickname, and never the address or the rest" do
    host = create(:user, **about, email: "maya.private@example.com")
    room = create(:room, host: host)
    sign_in host
    get room_join_path(room.code)
    follow_redirect! while response.redirect?
    expect(room.room_participants.find_by(participant_id: host.id).name).to eq("DJ Maya")

    sign_out host
    guest = create(:user, name: nil, email: "guest.private@example.com")
    sign_in guest
    get room_join_path(room.code)
    follow_redirect! while response.redirect?
    expect(response.body).not_to include("maya.private", "1991")
    expect(guest.nickname).to eq("guest.private")
  end

  it "shows admins the details" do
    sign_in create(:user, :admin)
    get admin_user_path(create(:user, **about))
    expect(response.body).to include("DJ Maya", "Woman", "1991", "Latvia")
  end
end
