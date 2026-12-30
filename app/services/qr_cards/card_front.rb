# frozen_string_literal: true

module QrCards
  # The front of a printed card; the QR code is on the other side.
  #
  #   info    artist, title and year
  #   marker  only an ArUco marker: a scan tells the song. The number helps to find the card in the answer.
  #
  # There is a limited number of markers. A song beyond them gets a card with its info.
  class CardFront
    CARD_WIDTH = 180
    CARD_HEIGHT = 252
    PADDING = 15

    def self.markers_available
      @markers_available ||= Dir.glob(Rails.root.join("vendor/assets/aruco/*.png")).size
    end

    def initialize(pdf, kind)
      @pdf = pdf
      @kind = kind
    end

    def draw(x, y, track:, number:, marker_path: nil)
      @pdf.stroke_color "CCCCCC"
      @pdf.stroke_rectangle [x, y], CARD_WIDTH, CARD_HEIGHT

      if @kind == "info" || marker_path.blank?
        draw_info(x, y, track)
      else
        draw_marker(x, y, marker_path)
      end
      text "##{number}", [x + 5, y - CARD_HEIGHT + 15], width: 30, height: 12, size: 8, color: "AAAAAA"
    end

    private

    def draw_info(x, y, track)
      place = { width: CARD_WIDTH - (2 * PADDING), align: :center, overflow: :shrink_to_fit }
      text track.artist_name.to_s.upcase, [x + PADDING, y - 20], size: 11, color: "666666", height: 40, valign: :top, **place
      text track.title, [x + PADDING, y - 80], size: 14, height: 80, valign: :center, style: :bold, **place
      return if track.release_year.blank?

      text track.release_year, [x + PADDING, y - CARD_HEIGHT + 50], size: 24, color: "333333", height: 30, valign: :bottom, style: :bold, **place
    end

    def draw_marker(x, y, marker_path)
      size = CARD_WIDTH - 30
      @pdf.image marker_path, at: [x + ((CARD_WIDTH - size) / 2), y - ((CARD_HEIGHT - size) / 2) - 10], width: size, height: size
      text "Scan deck to identify", [x, y - CARD_HEIGHT + 18], size: 7, color: "999999", width: CARD_WIDTH, height: 12, align: :center
    end

    def text(words, at, size:, color: "000000", **)
      words = words.to_s.gsub(/[\x00-\x08\x0B\x0C\x0E-\x1F]/, "")
      return if words.blank?

      @pdf.fill_color color
      @pdf.font_size(size) { @pdf.text_box(words, at: at, **) }
    end
  end
end
