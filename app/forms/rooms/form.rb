# frozen_string_literal: true

module Rooms
  class Form < ApplicationModelForm
    self.object_class_name = "Room"

    attr_accessor :host_id, :playlist_id

    def self.model_name
      ActiveModel::Name.new(self, nil, "RoomsForm")
    end

    def initialize(object, host: nil)
      super(object)
      @host = host
    end

    def create(attributes = {})
      self.host_id = @host&.id || attributes[:host_id]
      self.playlist_id = attributes[:playlist_id]
      object.host_id = host_id
      if playlist_id.present?
        object.playlist = access.playlists(:play).find_by(id: playlist_id)
        return refuse(:playlist_id, :invalid) unless object.playlist
      end
      object.listen_seconds = attributes[:listen_seconds] if object.playlist&.full_song_import? && attributes[:listen_seconds].present?
      return form_and_object_valid? && save unless @host

      @host.with_lock do
        next refuse(:base, :rooms_per_day, count: access.limit(:rooms_per_day)) if access.limit_reached?(:rooms_per_day)

        form_and_object_valid? && save
      end
    end

    private

    def access
      Access.for(@host)
    end

    def refuse(...)
      errors.add(...)
      false
    end
  end
end
