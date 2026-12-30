# frozen_string_literal: true

require "rails_helper"

RSpec.describe "TV screen", type: :request do
  let(:room) { create(:room) }
  let(:browser) { { "User-Agent" => "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36" } }

  it "opens for the host without making the host a player" do
    sign_in room.host
    get room_tv_path(room.code), headers: browser

    expect(response).to have_http_status(:ok)
    expect(response.body).to include('data-role="tv"', "data-room-token=", "&lt;svg")
    expect(room.room_participants).to be_empty
  end

  it "is closed to everyone else" do
    get room_tv_path(room.code), headers: browser
    expect(URI(response.location).path).to eq(new_user_session_path)

    sign_in create(:user)
    get room_tv_path(room.code), headers: browser
    expect(response).to redirect_to(root_path)
  end

  it "gives phones the controller once a TV runs the room" do
    get new_room_join_path(room.code), headers: browser
    post room_join_submit_path(room.code), params: { rooms_join_action: { name: "Anna" } }, headers: browser

    get room_join_path(room.code), headers: browser
    expect(response.body).to include('data-role="live"')

    room.update!(tv_mode: true)
    get room_join_path(room.code), headers: browser
    expect(response.body).to include('data-role="controller"', "data-room-token=")
  end

  it "takes the host straight to the TV screen when creating a room for it" do
    room
    sign_in create(:user)
    post rooms_path, params: { tv: "1", rooms_form: { playlist_id: "" } }, headers: browser
    expect(response).to redirect_to(room_tv_path(Room.order(:id).last.code))
  end
end
