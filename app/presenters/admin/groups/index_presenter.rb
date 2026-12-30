# frozen_string_literal: true

module Admin
  module Groups
    class IndexPresenter < ::IndexPresenter
      include Paged

      attr_reader :query, :state

      def initialize(state:, query:, page:)
        @state = state == "archived" ? "archived" : nil
        @query = query.to_s.squish.first(100)
        found = in_state.with_attached_image.ordered
        found = found.name_matches(@query) if @query.present?
        super(collection: page_of(found, page), decorator: false)
      end

      def page_title = t_context(".page_title")

      def groups = decorated_collection

      def members = @members ||= count(GroupMembership.where(group: groups).group(:group_id))

      def shares(type) = (@shares ||= count(ContentShare.where(grantee: groups).group(:grantee_id, :item_type))).fetch(type, 0)

      def none? = Group.none?

      def filters
        [[nil, t_context(".active"), Group.active.count], ["archived", t_context(".archived"), Group.archived.count]]
      end

      private

      def in_state = state ? Group.archived : Group.active

      def count(grouped) = grouped.count.tap { |counts| counts.default = 0 }
    end
  end
end
