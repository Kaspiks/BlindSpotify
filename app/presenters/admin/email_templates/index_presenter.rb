# frozen_string_literal: true

module Admin
  module EmailTemplates
    class IndexPresenter < ::IndexPresenter
      def initialize(templates:)
        super(collection: templates, decorator: false)
      end

      def page_title
        t_context(".page_title")
      end

      def templates
        decorated_collection
      end
    end
  end
end
