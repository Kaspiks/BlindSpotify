# frozen_string_literal: true

# Building blocks for the HTML emails. Email programs ignore most CSS, so everything that matters is written inline here.
# The newsletter editor reads EMAIL_TONES, EMAIL_FONTS and EMAIL_BLOCKS.
module EmailHelper
  INK = "#0E2226"
  PAPER = "#FFFFFF"

  # The slat colours of app/assets/tailwind/tokens.css, plus ink and paper.
  # background + text: a coloured area and the text on it. heading: the same colour, dark enough to read on white.
  # heading_dark: the same for dark mode. Every pair has a contrast of at least 4.5.
  EMAIL_TONES = {
    "drums" => { background: "#FF6242", text: INK, heading: "#AB2410", heading_dark: "#FF8D75" },
    "vocals" => { background: "#FF9BCB", text: INK, heading: "#A3285F", heading_dark: "#FF9BCB" },
    "bass" => { background: "#FFC52E", text: INK, heading: "#7A5200", heading_dark: "#FFC52E" },
    "melody" => { background: "#6FC3FF", text: INK, heading: "#0B5E94", heading_dark: "#6FC3FF" },
    "guitar" => { background: "#35C98A", text: INK, heading: "#0B6B45", heading_dark: "#4FD9A0" },
    "ink" => { background: INK, text: "#F3F7F4", heading: INK, heading_dark: "#F3F7F4" },
    "paper" => { background: PAPER, text: INK, heading: INK, heading_dark: "#F3F7F4" }
  }.freeze

  # Top to bottom, as on every blind (DesignHelper::SLATS).
  EMAIL_BARS = %w[drums vocals bass melody guitar].freeze

  # Without quotes, so they can stand in a style attribute.
  EMAIL_FONTS = {
    "Plain" => "Avenir Next, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif",
    "Heavy" => "Arial Black, Avenir Next, Roboto, Helvetica Neue, Arial, sans-serif",
    "Arial" => "Arial, Helvetica, sans-serif",
    "Verdana" => "Verdana, Geneva, sans-serif",
    "Trebuchet" => "Trebuchet MS, Helvetica, sans-serif",
    "Georgia" => "Georgia, Times New Roman, serif",
    "Courier" => "Courier New, Courier, monospace"
  }.freeze

  EMAIL_BLOCKS = %w[heading text image banner button divider spacer feature characters].freeze

  # Inside the outline of the card, and inside its side padding.
  CARD_WIDTH = 594
  TEXT_WIDTH = 538
  LINE_UPS = 3

  RICH_TEXT_STYLES = {
    "p" => "margin:0 0 12px",
    "ul" => "margin:0 0 12px;padding:0 0 0 22px",
    "ol" => "margin:0 0 12px;padding:0 0 0 24px",
    "li" => "margin:0 0 6px",
    "a" => "color:#{INK};font-weight:700;text-decoration:underline",
    "h2" => "margin:14px 0 8px;font-family:#{EMAIL_FONTS["Heavy"]};font-size:23px;line-height:1.2;font-weight:900",
    "h3" => "margin:12px 0 6px;font-family:#{EMAIL_FONTS["Heavy"]};font-size:18px;line-height:1.25;font-weight:900"
  }.freeze
  RICH_TEXT_CLASSES = { "a" => "em-text", "h2" => "em-heavy", "h3" => "em-heavy" }.freeze

  def email_tone(name, fallback: "ink")
    EMAIL_TONES[name.to_s] || EMAIL_TONES.fetch(fallback)
  end

  def email_tone_name(name, fallback: "ink")
    EMAIL_TONES.key?(name.to_s) ? name.to_s : fallback
  end

  def email_align(value)
    %w[left center right].include?(value.to_s) ? value.to_s : "left"
  end

  # Absolute address for a path of this site or a full link. Anything else (javascript:, data:) gives nil.
  def email_url(value)
    url = value.to_s.strip
    return "#{email_base_url}#{url}" if url.match?(%r{\A/(?!/)})

    url if url.match?(%r{\A(https?://|mailto:)}i)
  end

  # A picture from public/email.
  def email_image_url(name)
    "#{email_base_url}/email/#{name}"
  end

  # `width` is the largest width in pixels; on a narrow screen the picture shrinks with it.
  def email_image(src, width:, alt: "", style: nil)
    url = email_url(src)
    return if url.nil?

    base = "display:block;width:100%;max-width:#{width}px;height:auto;border:0;" \
           "font-family:#{EMAIL_FONTS["Plain"]};font-size:16px;line-height:1.4;font-weight:700"
    tag.img(src: url, alt: alt.to_s, width: width, height: email_image_height(url, width), style: [base, style].compact.join(";"))
  end

  # A key like .btn on the site: an ink outline and a thick lip. Padding sits on the link, so all of it can be pressed.
  def email_button(label, url, tone: "drums")
    href = email_url(url)
    return if label.blank? || href.nil?

    name = email_tone_name(tone, fallback: "drums")
    colours = email_tone(name)
    link = link_to(label, href, style: "display:block;padding:14px 28px;font-family:#{EMAIL_FONTS["Plain"]};font-size:18px;" \
                                       "line-height:22px;font-weight:800;color:#{colours[:text]};text-decoration:none;text-align:center")
    cell = tag.td(link, align: "center", bgcolor: colours[:background], class: "em-key em-key-#{name}",
      style: "background-color:#{colours[:background]};border:3px solid #{INK};border-bottom-width:8px;border-radius:8px;mso-padding-alt:14px 28px")
    tag.table(tag.tr(cell), role: "presentation", cellpadding: 0, cellspacing: 0, border: 0, class: "em-btn", style: "border-collapse:separate")
  end

  # Red on white, ink on a colour: the same rule as .btn-primary.
  def email_button_tone_on(tone)
    %w[ink paper].include?(tone.to_s) ? "drums" : "ink"
  end

  # Adds our inline styles to HTML that Ruby has already sanitised. Styles written in the editor win.
  def email_rich_text(html)
    fragment = Nokogiri::HTML::DocumentFragment.parse(html.to_s)
    fragment.css(RICH_TEXT_STYLES.keys.join(",")).each do |node|
      node["style"] = [RICH_TEXT_STYLES.fetch(node.name), node["style"].presence].compact.join(";")
      node["class"] = RICH_TEXT_CLASSES[node.name] if RICH_TEXT_CLASSES.key?(node.name)
      next unless node.name == "a"

      url = email_url(node["href"])
      url ? node["href"] = url : node.delete("href")
    end
    fragment.to_html.html_safe # rubocop:disable Rails/OutputSafety
  end

  # The same HTML for the text part of the email.
  def email_plain_text(html)
    fragment = Nokogiri::HTML::DocumentFragment.parse(html.to_s)
    fragment.css("br").each { |node| node.replace("\n") }
    fragment.css("a").each do |node|
      url = email_url(node["href"])
      node.replace(Nokogiri::XML::Text.new([node.text, ("(#{url})" if url && url != node.text)].compact.join(" "), node.document))
    end
    fragment.css("ul, ol").each do |list|
      list.css("li").each_with_index do |item, index|
        item.content = "#{list.name == "ol" ? "#{index + 1}." : "-"} #{item.text.strip}\n"
      end
    end
    fragment.css("p, h2, h3, ul, ol").each { |node| node.add_child(Nokogiri::XML::Text.new("\n\n", node.document)) }
    fragment.text.gsub(/[ \t]+\n/, "\n").gsub(/\n{3,}/, "\n\n").strip
  end

  # One of the ready-made rows of characters. The same seed always gives the same row.
  def email_characters_url(seed)
    email_image_url("characters-#{(seed.to_s.sum % LINE_UPS) + 1}.png")
  end

  # Shown only in the editor, where a block has nothing in it yet. Pass `color` on a coloured ground.
  def email_placeholder(key, color: nil)
    tag.p(t("emails.editor.#{key}"), class: ("em-soft" unless color),
      style: "margin:0;padding:18px;border:2px dashed #7D9094;font-family:#{EMAIL_FONTS["Plain"]};font-size:16px;line-height:1.4;" \
             "color:#{color || "#46595C"};text-align:center")
  end

  private

  def email_base_url
    options = Rails.application.config.action_mailer.default_url_options || {}
    protocol = options.fetch(:protocol, "http").to_s.delete_suffix("://")
    port = options[:port]
    "#{protocol}://#{options.fetch(:host, "localhost")}#{":#{port}" if port.present?}"
  end

  # Known only for our own pictures. PNG: bytes 16 to 23, GIF: bytes 6 to 9. Keeps the layout still while pictures load.
  def email_image_height(url, width)
    name = url.delete_prefix("#{email_base_url}/email/")
    return unless name.match?(/\A[\w-]+\.(png|gif)\z/)

    file = Rails.public_path.join("email", name)
    return unless file.file?

    real_width, real_height = name.end_with?(".gif") ? file.binread(4, 6).unpack("v2") : file.binread(8, 16).unpack("N2")
    (real_height * width / real_width.to_f).round
  end
end
