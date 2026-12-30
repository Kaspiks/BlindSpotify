# frozen_string_literal: true

module Admin
  module Newsletters
    class IndexPresenter < ::IndexPresenter
      def initialize(newsletters:)
        super(collection: newsletters, decorator: false)
      end

      def page_title
        t_context(".page_title")
      end

      def newsletters
        @newsletters ||= decorated_collection.map { |newsletter| ShowPresenter.new(newsletter: newsletter) }
      end

      def readers
        @readers ||= NewsletterSubscriber.active.count
      end
    end
  end
end
