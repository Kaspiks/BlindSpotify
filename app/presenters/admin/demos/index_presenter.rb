# frozen_string_literal: true

module Admin
  module Demos
    class IndexPresenter < ApplicationPresenter
      def page_title = t_context(".page_title")

      def demos
        @demos ||= SongDemo.with_sound.newest_first.to_a
      end

      # What testers get at the shared link right now.
      def status
        playing = demos.count(&:playing?)
        return t_context(".status.none") if playing.zero?

        "#{t_context(".status.playing", count: playing)} #{t_context(".status.testers", count: testers)}"
      end

      # :on, :off, or :gone when the song or its parts are missing.
      def state(demo)
        return :gone unless demo.playable?

        demo.enabled? ? :on : :off
      end

      def groups
        @groups ||= Group.active.ordered.to_a
      end

      def chosen?(group)
        @chosen_ids ||= SongDemo.groups.map(&:id)
        @chosen_ids.include?(group.id)
      end

      private

      def testers
        User.where(suspended_at: nil).where(id: GroupMembership.where(group_id: SongDemo.groups.select(:id)).select(:user_id)).count
      end
    end
  end
end
