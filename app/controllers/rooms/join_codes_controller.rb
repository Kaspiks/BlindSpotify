# frozen_string_literal: true

module Rooms
  # GET /join?code=... from the home page. Only looks the room up; joining itself happens on the next page.
  class JoinCodesController < ApplicationController
    CODE_FORMAT = /\A[A-Z0-9]{#{CodeGenerationService::CODE_LENGTH}}\z/

    skip_before_action :authenticate_user!

    def show
      code = params[:code].to_s.gsub(/[^A-Za-z0-9]/, '').upcase
      return try_again(:blank, code) if code.blank?
      return try_again(:malformed, code) unless code.match?(CODE_FORMAT)

      room = Room.find_by(code: code)
      room && RoomPolicy.new(current_user, room).show? ? redirect_to(room_join_path(room.code)) : try_again(:unknown, code)
    end

    private

    # Closed and unknown rooms get the same answer.
    def try_again(reason, code)
      flash[:join_error] = t_context(".#{reason}")
      flash[:join_code] = code.first(12)
      redirect_to root_path(anchor: 'join')
    end
  end
end
