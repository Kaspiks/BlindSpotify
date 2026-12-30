# frozen_string_literal: true

module Admin
  module Invitations
    class IndexPresenter < ::IndexPresenter
      include Paged

      attr_reader :state, :group, :general

      alias_method :general?, :general

      def initialize(state:, group_id:, page:)
        @state = state == "stopped" ? "stopped" : nil
        @general = group_id == "none"
        @group = Group.find_by(id: group_id) unless @general
        found = in_state(@state).includes(:created_by, :role, :group, :people).newest_first
        super(collection: page_of(found, page), decorator: false)
      end

      def page_title = t_context(".page_title")

      def invitations = decorated_collection

      # What the page was filtered by, for its links.
      def chosen_group = general? ? "none" : group&.id

      def none? = GroupInvitation.none?

      def filters
        [[nil, t_context(".usable"), in_state(nil).count], ["stopped", t_context(".stopped"), in_state("stopped").count]]
      end

      private

      def in_state(state)
        all = group ? group.group_invitations : GroupInvitation.all
        all = all.general if general?
        usable = GroupInvitation.usable.select(:id)
        state ? all.where.not(id: usable) : all.where(id: usable)
      end
    end
  end
end
