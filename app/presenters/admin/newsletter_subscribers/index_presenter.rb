# frozen_string_literal: true

module Admin
  module NewsletterSubscribers
    class IndexPresenter < ::IndexPresenter
      STATES = %w[active waiting stopped].freeze
      PER_PAGE = 50

      attr_reader :state, :query, :page

      def initialize(state:, query:, page:)
        @state = STATES.include?(state) ? state : nil
        @query = query.to_s.strip.first(100)
        @page = [page.to_i, 1].max
        super(collection: find, decorator: false)
      end

      def page_title
        t_context(".page_title")
      end

      def subscribers
        decorated_collection.first(PER_PAGE)
      end

      def more?
        decorated_collection.size > PER_PAGE
      end

      def counts
        @counts ||= STATES.index_with { |name| in_state(name).count }
      end

      def state_of(subscriber)
        return "active" if subscriber.active?

        subscriber.unsubscribed_at? ? "stopped" : "waiting"
      end

      def state_label(name)
        t_context(".states.#{name}")
      end

      def state_tag(subscriber)
        reason = subscriber.stop_reason if subscriber.unsubscribed_at?
        reason ? t_context(".reasons.#{reason}") : state_label(state_of(subscriber))
      end

      def filters
        [[nil, t_context(".states.all"), counts.values.sum], *STATES.map { |name| [name, state_label(name), counts[name]] }]
      end

      private

      def find
        found = state ? in_state(state) : NewsletterSubscriber.all
        found = found.where("email LIKE ?", "%#{NewsletterSubscriber.sanitize_sql_like(query.downcase)}%") if query.present?
        found.order(created_at: :desc, id: :desc).offset((page - 1) * PER_PAGE).limit(PER_PAGE + 1).to_a
      end

      def in_state(name)
        case name
        when "active" then NewsletterSubscriber.active
        when "waiting" then NewsletterSubscriber.where(confirmed_at: nil, unsubscribed_at: nil)
        when "stopped" then NewsletterSubscriber.where.not(unsubscribed_at: nil)
        end
      end
    end
  end
end
