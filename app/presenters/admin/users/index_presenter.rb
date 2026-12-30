# frozen_string_literal: true

module Admin
  module Users
    class IndexPresenter < ::IndexPresenter
      include Paged

      FILTERS = %i[group role tier state].freeze
      STATES = %w[admin suspended].freeze

      attr_reader :query, :chosen

      def initialize(params:)
        @query = params[:q].to_s.squish.first(100)
        @chosen = params.permit(*FILTERS).to_h.compact_blank
        super(collection: page_of(found, params[:page]), decorator: false)
      end

      def page_title = t_context(".page_title")

      def users = decorated_collection

      def total = User.count

      def filtered? = query.present? || chosen.any?

      def params = chosen.merge("q" => query).compact_blank

      def choices
        {
          group: ::Group.active.ordered.pluck(:name, :id), role: Role.ordered.pluck(:name, :id), tier: Tier.ordered.pluck(:name, :id),
          state: STATES.map { |state| [t_context(".states.#{state}"), state] }
        }
      end

      private

      def found
        users = User.includes(:role, :tier, :groups).order(created_at: :desc, id: :desc)
        users = users.where(id: GroupMembership.where(group_id: chosen["group"]).select(:user_id)) if chosen["group"]
        users = users.where(in_default(Role, "role")) if chosen["role"]
        users = users.where(in_default(Tier, "tier")) if chosen["tier"]
        users = users.admins if chosen["state"] == "admin"
        users = users.where.not(suspended_at: nil) if chosen["state"] == "suspended"
        query.present? ? users.merge(User.email_matches(query).or(User.name_matches(query))) : users
      end

      # People who were given none have the default one.
      def in_default(model, name)
        ids = [chosen[name].to_i]
        ids << nil if model.default&.id == ids.first
        { "#{name}_id" => ids }
      end
    end
  end
end
