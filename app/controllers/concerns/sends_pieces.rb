# frozen_string_literal: true

# Whole songs are large. The player asks for the first seconds of each part, and for the rest while they play
# (app/javascript/live_room/tv/songDownload.ts).
module SendsPieces
  extend ActiveSupport::Concern

  private

  def piece_wanted?(file)
    request.headers["Range"].present? && file.filename.extension == "mp3"
  end

  def send_piece(file)
    size = file.byte_size
    ranges = Rack::Utils.get_byte_ranges(request.headers["Range"], size)
    return head(:range_not_satisfiable, "Content-Range" => "bytes */#{size}") unless ranges&.one?

    range = ranges.first
    response.headers.merge!("Cache-Control" => "private, no-store", "Accept-Ranges" => "bytes",
                            "Content-Range" => "bytes #{range.begin}-#{range.end}/#{size}")
    send_data file.download_chunk(range), type: "audio/mpeg", disposition: "inline", status: :partial_content
  end
end
