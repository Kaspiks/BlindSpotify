# frozen_string_literal: true

module Admin
  module AccessEvents
    class IndexPresenter < ::IndexPresenter
      include Paged

      attr_reader :query, :group

      def initialize(query:, group_id:, page:)
        @query = query.to_s.squish.first(100)
        @group = Group.find_by(id: group_id)
        found = AccessEvent.newest_first
        found = found.where(group: @group) if @group
        found = found.where("details::text ILIKE ?", "%#{AccessEvent.sanitize_sql_like(@query)}%") if @query.present?
        super(collection: page_of(found, page), decorator: false)
      end

      def page_title = t_context(".page_title")

      def events = decorated_collection
    end
  end
end
