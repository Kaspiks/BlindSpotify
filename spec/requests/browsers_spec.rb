# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Which browsers may in", type: :request do
  let(:room) { create(:room) }

  android = "Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) "
  iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS %s like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/%s Mobile/15E148 Safari/604.1"

  {
    "Samsung Internet 22" => "#{android}SamsungBrowser/22.0 Chrome/111.0.0.0 Mobile Safari/537.36",
    "Samsung Internet 24" => "#{android}SamsungBrowser/24.0 Chrome/117.0.0.0 Mobile Safari/537.36",
    "a page inside an Android app" => "#{android}Version/4.0 Chrome/115.0.0.0 Mobile Safari/537.36",
    "Opera on Android" => "#{android}Chrome/130.0.0.0 Mobile Safari/537.36 OPR/86.0.0.0",
    "an iPhone with iOS 16.6" => format(iphone, "16_6", "16.6"),
    "Firefox 128" => "Mozilla/5.0 (Android 13; Mobile; rv:128.0) Gecko/128.0 Firefox/128.0"
  }.each do |name, agent|
    it "lets #{name} into a room" do
      get "/r/#{room.code}", headers: { "User-Agent" => agent }
      expect(response).to redirect_to("/r/#{room.code}/join")
    end
  end

  {
    "Chrome 99" => "#{android}Chrome/99.0.0.0 Mobile Safari/537.36",
    "an iPhone with iOS 15" => format(iphone, "15_8", "15.6.6")
  }.each do |name, agent|
    it "shows #{name} another way in and writes it down" do
      allow(Rails.logger).to receive(:warn).and_call_original
      get "/r/#{room.code}", headers: { "User-Agent" => agent }
      expect(response).to have_http_status(:not_acceptable)
      expect(response.body).to include("too old for BlindJam", "Open in Chrome")
      expect(Rails.logger).to have_received(:warn).with(include("[Browser] Refused: Mozilla"))
    end
  end
end
