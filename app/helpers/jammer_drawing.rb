# The Jammers for Rails pages. Same choices and same drawing data as app/javascript/controllers/fx/jammer.js.
module JammerDrawing
  SOURCE = Rails.root.join("app/javascript/controllers/fx/jammer.js")
  MASK = 0xffffffff

  module_function

  def svg(seed, mood = "idle")
    pick = chooser(seed)
    body = take(pick, parts["bodies"])
    colour = take(pick, parts["colours"])
    band = take(pick, colour["folds"])
    top = take(pick, body["solo"] ? parts["tops"].reject { |t| t["side"].empty? } : parts["tops"])
    mark = take(pick, parts["marks"])
    pattern = take(pick, parts["patterns"])

    eyes = take(pick, parts["eyes"])
    smile = take(pick, parts["smiles"])

    values = { "x" => "", "over" => "" }.merge(body, colour.except("folds"), parts["moods"].fetch(mood.to_s), places(body),
      %w[b bd p].zip(band).to_h, parts.slice("o", "cloth", "knot", "knotTop"),
      **eyes, "smile" => smile, "mark" => body["plain"] ? "" : mark, "pattern" => pattern, "side" => top["side"], "mid" => mood.to_s == "winner" ? "" : top["mid"],
      "feet" => body["f"].zero? ? "" : parts["feet"], "id" => "jm#{SecureRandom.hex(4)}")

    5.times.reduce(parts["svg"]) { |svg, _| svg.gsub(/\{(\w+)\}/) { values.fetch($1).to_s } }
  end

  def phase(seed)
    chooser("#{seed}~").call(100) / 100.0
  end

  def places(body)
    a, s, f, w, wu, m, face, up = body.values_at("a", "s", "f", "w", "wu", "m", "face", "up")
    side = (w * 0.6 + 0.5).floor
    { "al" => 100 - a, "ar" => 100 + a, "sl" => 100 - s, "sr" => 100 + s, "fl" => 100 - f, "fr" => 100 + f,
      "lift" => f.zero? ? 0 : -15, "kx" => 102 + w, "kxu" => 102 + wu, "gy" => m + 26, "cl" => 100 - side, "cr" => 100 + side, "cup" => 106 - w, "tear" => face + 34, "eye" => up + 40 }
  end

  def take(pick, list)
    list[pick.call(list.size)]
  end

  def chooser(seed)
    h = 2_166_136_261
    seed.to_s.strip.downcase.each_codepoint { |c| h = ((h ^ c) * 16_777_619) & MASK }
    lambda do |size|
      h = ((h ^ (h >> 15)) * 2_246_822_519) & MASK
      h ^= h >> 13
      h % size
    end
  end

  def parts
    @parts ||= JSON.parse(SOURCE.read.split("const PARTS =", 2).last)
  end
end
