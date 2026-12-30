# frozen_string_literal: true

module Api
  # Groups and people as data, for the owner's assistant (docs/access.md). It only reads, and it does not exist without
  # ACCESS_API_TOKEN: whoever has that token sees the name and email address of everybody.
  class AccessController < ActionController::API
    SHORTEST_TOKEN = 32

    rate_limit to: 120, within: 1.minute
    before_action :check_token

    def groups
      render json: { groups: Api::AccessPresenter.groups(query: text(:q), archived: params[:archived] == "true") }
    end

    def users
      render json: Api::AccessPresenter.users(query: text(:q), group: text(:group), page: params[:page].to_i)
    end

    # By number or by email address.
    def user
      who = text(:who)
      user = who.match?(/\A\d{1,18}\z/) ? User.find_by(id: who) : User.find_by(email: who.downcase)
      return render json: { error: "Nobody has that number or email address." }, status: :not_found unless user

      render json: Api::AccessPresenter.user(user)
    end

    private

    def check_token
      response.headers["Cache-Control"] = "no-store"
      token = ENV["ACCESS_API_TOKEN"].to_s
      return head :not_found if token.length < SHORTEST_TOKEN

      given = request.authorization.to_s.delete_prefix("Bearer ")
      head :unauthorized unless ActiveSupport::SecurityUtils.secure_compare(given, token)
    end

    def text(name)
      params[name].is_a?(String) ? params[name].squish.first(200) : ""
    end
  end
end
