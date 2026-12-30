# The shared pieces of the interface, all drawn as a window blind. See DESIGN.md.
# React versions live in app/javascript/live_room/ui.
module DesignHelper
  # Order of the slats from top to bottom. Not the order of the rainbow, on purpose.
  SLATS = %w[drums vocals bass melody guitar].freeze
  # The logo: five slats, the fourth tipped open (components.css colours it).
  BRAND_SLATS = ["M0 0h40v6.4H0z", "M0 8.4h40v6.4H0z", "M0 16.8h40v6.4H0z", "M0 28 40 21.6v5L0 33z", "M0 33.6h40V40H0z"].freeze

  def brand_mark(class: nil)
    paths = BRAND_SLATS.map { |d| tag.path(d: d) }
    tag.svg(safe_join(paths), viewBox: "0 0 40 40", fill: "currentColor", class: class_names("brand-mark", binding.local_variable_get(:class)), "aria-hidden": true, focusable: false)
  end

  def brand_lockup(class: nil)
    tag.span(safe_join([brand_mark, tag.span("BlindJam")]), class: class_names("brand", binding.local_variable_get(:class)))
  end

  # Hides its block until it gets the class is-open. Shut content is also hidden from screen readers.
  def blind(open: false, class: nil, **options, &block)
    content = tag.div(block ? capture(&block) : nil, class: "blind-content")
    tag.div(content + slats("blind-slats", "slat blind-slat"), class: class_names("blind", binding.local_variable_get(:class), "is-open": open), **options)
  end

  # A picture, or a blind drawn from the seed when there is none.
  def cover(url, seed:, class: nil, alt: "")
    picture = image_tag(url, alt: alt, loading: "lazy", decoding: "async", onerror: "this.remove()") if url.present?
    tag.span(safe_join([cover_slats(seed), picture].compact), class: class_names("cover", binding.local_variable_get(:class)))
  end

  # A player's character: seed is the player's name. Size it with a class; its feet stand on the bottom edge.
  def jammer(seed, mood: "idle", class: nil)
    tag.span(raw(JammerDrawing.svg(seed, mood)), class: class_names("jammer", binding.local_variable_get(:class)), # rubocop:disable Rails/OutputSafety
      data: { mood: mood }, style: "--phase:#{JammerDrawing.phase(seed)}", "aria-hidden": true)
  end

  def slat_loader(label: "Loading", class: nil)
    tag.span(safe_join([slats("slats", "slat fx-turn-loop"), tag.span(label)]), class: class_names("slat-loader", binding.local_variable_get(:class)), role: "status")
  end

  # Scripts move it by setting the style property --value (0 to 1).
  def slat_meter(value:, max:, label:, class: nil, **options)
    max = [max.to_i, 1].max
    share = (value.to_f / max).clamp(0, 1).round(4)
    tag.div(tag.i, class: class_names("meter", binding.local_variable_get(:class)), role: "progressbar", "aria-label": label,
      "aria-valuemin": 0, "aria-valuemax": max, "aria-valuenow": value.to_i,
      style: "--segments:#{max.clamp(2, 24)};--value:#{share}", **options)
  end

  def code_tiles(code, class: nil)
    letters = code.to_s.chars.map { |c| tag.span(c, "aria-hidden": true) }
    tag.span(safe_join(letters), class: class_names("code-tiles", binding.local_variable_get(:class)), role: "img", "aria-label": code.to_s.chars.join(" "))
  end

  private

  def slats(wrapper_class, slat_class)
    tag.span(safe_join(SLATS.each_index.map { |i| tag.span(class: slat_class, style: "--i:#{i}") }), class: wrapper_class, "aria-hidden": true)
  end

  # Same seed, same picture. Must match coverSlats in live_room/ui/coverSlats.ts.
  def cover_slats(seed)
    n = seed.to_s.each_char.reduce(7) { |sum, c| (sum * 31 + c.ord) % 1_000_003 }
    tones = SLATS.dup
    slats = SLATS.each_index.map do |i|
      tone = tones.delete_at((n / (3**i)) % tones.size)
      height = [1, 2, 3, 5, 8][(n / (5**i)) % 5]
      tag.span(class: "slat", style: "--h:#{height};--tone:var(--color-#{tone})")
    end
    tag.span(safe_join(slats), class: "cover-slats", "aria-hidden": true)
  end
end
