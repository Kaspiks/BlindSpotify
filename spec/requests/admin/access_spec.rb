# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Access to the admin area" do
  # Every admin route, so a new page is covered without touching this file.
  def self.admin_routes
    Rails.application.reload_routes_unless_loaded
    Rails.application.routes.routes.filter_map do |route|
      path = route.path.spec.to_s.delete_suffix("(.:format)")
      next unless path.start_with?("/admin")

      [route.verb.presence || "GET", path.gsub(/:\w+/, "1")]
    end.uniq
  end

  it "covers the admin routes" do
    expect(self.class.admin_routes.size).to be > 20
  end

  admin_routes.each do |verb, path|
    it "sends a normal account home from #{verb} #{path}" do
      sign_in create(:user)
      process(verb.downcase.to_sym, path)

      expect(response).to redirect_to(root_path)
      expect(flash[:alert]).to eq("Only admin accounts can open that page.")
    end

    it "asks a signed-out visitor to sign in at #{verb} #{path}" do
      process(verb.downcase.to_sym, path)

      expect(response).to have_http_status(:redirect)
      expect(URI(response.location).path).to eq(new_user_session_path)
    end
  end

  it "refuses a role that is not an admin account" do
    role = create(:role, permissions: Permission.all)
    sign_in create(:user, role: role)
    get admin_classification_items_path

    expect(response).to redirect_to(root_path)
  end

  it "answers 403 to a normal account asking for data" do
    sign_in create(:user)
    get admin_users_path, headers: { "Accept" => "application/json" }

    expect(response).to have_http_status(:forbidden)
  end

  it "lets an admin account in" do
    sign_in create(:user, :admin)
    get admin_root_path

    expect(response).to have_http_status(:ok)
  end
end
