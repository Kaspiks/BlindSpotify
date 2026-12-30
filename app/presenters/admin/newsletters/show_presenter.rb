# frozen_string_literal: true

module Admin
  module Newsletters
    class ShowPresenter < ApplicationPresenter
      TONES = { "scheduled" => "tag-busy", "sending" => "tag-busy", "sent" => "tag-good", "failed" => "tag-bad" }.freeze

      attr_reader :newsletter

      delegate :id, :name, :subject, :status, :counts, :problem, :draft?, :scheduled?, :sending?, :sent?, :failed?, :editable?, :repeating?, :for_groups?, to: :newsletter

      def initialize(newsletter:)
        super()
        @newsletter = newsletter
      end

      def status_label
        t_context(".statuses.#{status}")
      end

      def status_class
        ["tag", TONES[status]].compact.join(" ")
      end

      # When it goes out, or went out, as the clock shows it where it was planned.
      def time
        at = newsletter.started_at || newsletter.scheduled_at
        at && clock(at)
      end

      def clock(time)
        time.in_time_zone(newsletter.zone).strftime("%-d %b %Y, %H:%M")
      end

      def repeats
        t_context(".repeats.#{newsletter.repeats}") if repeating?
      end

      def readers
        @readers ||= newsletter.readers.count
      end

      def groups
        @groups ||= Group.active.ordered.to_a
      end

      def group_names
        newsletter.groups.ordered.pluck(:name).to_sentence
      end

      # Members who never asked for newsletters, so they get none.
      def members_left_out
        newsletter.for_groups? ? newsletter.members.count - readers : 0
      end

      # What stops readers from opening the demo this email points to.
      def demo_problem
        # /demo leads to all of them, /demo/3 to one.
        wanted = newsletter.blocks.to_json.scan(%r{/demo(?:/(\d+))?(?=["?#\\])}).flatten
        return if wanted.empty? || !editable?

        playing = SongDemo.playing.map { |demo| demo.id.to_s }
        return t_context(".demo.off") if playing.empty? || (wanted.compact - playing).any?
        return t_context(".demo.everybody") unless newsletter.for_groups?

        shut = newsletter.groups.active.where.not(id: SongDemo.groups.select(:id)).ordered.pluck(:name)
        t_context(".demo.groups", groups: shut.to_sentence) if shut.any?
      end

      def not_ready
        newsletter.ready_problems.map { |problem| t_context(".not_ready.#{problem}") }
      end

      # [number, label] for the ones that mean something yet.
      def numbers
        numbers = [[counts[:sent], t_context(".numbers.sent", total: counts[:total])]]
        numbers << [counts[:delivered], t_context(".numbers.delivered")] if ENV["RESEND_WEBHOOK_SECRET"].present? || counts[:delivered].positive?
        if newsletter.tracking
          numbers << [counts[:opened], t_context(".numbers.opened", percent: percent(counts[:opened]))]
          numbers << [counts[:clicked], t_context(".numbers.clicked", percent: percent(counts[:clicked]))]
        end
        numbers << [counts[:failed], t_context(".numbers.failed")] if counts[:failed].positive?
        numbers << [counts[:complained], t_context(".numbers.complained")] if counts[:complained].positive?
        numbers
      end

      def failures
        @failures ||= newsletter.deliveries.includes(:subscriber).where(status: "failed").or(newsletter.deliveries.where.not(bounced_at: nil)).order(:id).limit(50)
      end

      def can_resume?
        failed? && newsletter.deliveries.where(status: %w[pending sending failed]).exists?
      end

      # Tomorrow at ten, as a start.
      def suggested_time
        (newsletter.local_scheduled_at || 1.day.from_now.in_time_zone(newsletter.zone).change(hour: 10)).strftime("%Y-%m-%dT%H:%M")
      end

      private

      def percent(count)
        counts[:sent].zero? ? 0 : (count * 100.0 / counts[:sent]).round
      end
    end
  end
end
