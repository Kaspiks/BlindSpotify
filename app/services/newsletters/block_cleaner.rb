# frozen_string_literal: true

module Newsletters
  # Turns whatever the editor sends into blocks that are safe to put into an email: known types, known fields, short
  # texts, HTML from a short list of tags, links to web pages or email addresses, and pictures of our own.
  class BlockCleaner < ApplicationService
    MAX_BLOCKS = 60
    TEXT = 300
    HTML = 20_000
    TAGS = %w[p br strong b em i u s a ul ol li h2 h3 span].freeze
    ATTRIBUTES = %w[href style].freeze
    STYLES = %w[color font-family font-size text-align].freeze
    PICTURE = %r{\A(/email/[\w-]+\.(png|gif)|/newsletter/images/\w+\.(png|jpg|gif))\z}
    TONES = EmailHelper::EMAIL_TONES.keys
    ALIGN = %w[left center right].freeze

    FIELDS = {
      "heading" => { "text" => :text, "level" => %w[1 2], "align" => ALIGN, "color" => ["ink", *(TONES - %w[ink paper])] },
      "text" => { "html" => :html, "align" => ALIGN },
      "image" => { "src" => :picture, "alt" => :text, "link" => :link, "width" => (25..100), "rounded" => :boolean, "align" => %w[center left right] },
      "banner" => { "src" => :picture, "alt" => :text, "eyebrow" => :text, "title" => :text, "text" => :text, "label" => :text, "url" => :link, "tone" => TONES.rotate(2) },
      "button" => { "label" => :text, "url" => :link, "tone" => TONES, "align" => ALIGN },
      "divider" => { "style" => %w[line bars], "tone" => ["ink", *(TONES - ["ink"])] },
      "spacer" => { "size" => (8..80) },
      "feature" => { "src" => :picture, "alt" => :text, "title" => :text, "html" => :html, "label" => :text, "url" => :link, "side" => %w[left right] },
      "characters" => { "seed" => :text }
    }.freeze

    def initialize(blocks)
      @blocks = blocks
    end

    def call
      ids = Set.new
      list.first(MAX_BLOCKS).filter_map do |raw|
        raw = raw.to_unsafe_h if raw.respond_to?(:to_unsafe_h)
        next unless raw.is_a?(Hash)

        raw = raw.stringify_keys
        fields = FIELDS[raw["type"].to_s]
        next unless fields

        id = raw["id"].to_s[/\A[\w-]{1,60}\z/]
        id = SecureRandom.hex(6) if id.nil? || ids.include?(id)
        ids << id
        { "id" => id, "type" => raw["type"].to_s }.merge(fields.to_h { |name, rule| [name, clean(raw[name], rule)] })
      end
    end

    private

    def list
      blocks = @blocks.is_a?(String) ? JSON.parse(@blocks) : @blocks
      blocks.is_a?(Array) ? blocks : []
    rescue JSON::ParserError
      []
    end

    def clean(value, rule)
      case rule
      when Array then rule.include?(value.to_s) ? value.to_s : rule.first
      when Range then value.nil? ? (rule.end == 100 ? 100 : 24) : value.to_i.clamp(rule)
      when :boolean then ActiveModel::Type::Boolean.new.cast(value) || false
      when :text then value.to_s.gsub(/[[:cntrl:]]/, " ").squish.first(TEXT)
      when :picture then value.to_s[PICTURE].to_s
      when :link then link(value)
      when :html then html(value)
      end
    end

    def link(value)
      url = value.to_s.strip.first(2000)
      return "" if url.blank?

      url = "mailto:#{url}" if url.match?(NewsletterSubscriber::EMAIL)
      url = "https://#{url}" if url.match?(/\A[\w-]+(\.[\w-]+)+([\/?#]|\z)/)
      uri = URI.parse(url)
      return url if uri.is_a?(URI::HTTP) && uri.host.present?
      return url if uri.is_a?(URI::MailTo)

      url.match?(%r{\A/(?!/)}) ? url : ""
    rescue URI::InvalidURIError
      ""
    end

    def html(value)
      fragment = Loofah.html5_fragment(sanitizer.sanitize(value.to_s.first(HTML), tags: TAGS, attributes: ATTRIBUTES).to_s)
      fragment.css("*").each do |node|
        node.delete("href") unless node.name == "a"
        node["href"] = link(node["href"]) if node.name == "a"
        style = styles(node["style"])
        style ? node["style"] = style : node.delete("style")
      end
      fragment.css("a").each { |node| node.replace(node.children) if node["href"].blank? }
      fragment.text.strip.empty? ? "" : fragment.to_s
    end

    def styles(value)
      kept = value.to_s.split(";").filter_map do |rule|
        name, setting = rule.split(":", 2).map { |part| part.to_s.strip }
        next unless STYLES.include?(name.to_s.downcase)

        setting = style_value(name.downcase, setting)
        "#{name.downcase}:#{setting}" if setting
      end
      kept.join(";").presence
    end

    def style_value(name, value)
      case name
      when "color" then value[/\A#\h{6}\z/] || hex(value)
      when "font-family" then EmailHelper::EMAIL_FONTS.values.find { |font| font.delete(" ").casecmp?(value.to_s.delete("\"' ")) }
      when "font-size" then (size = value[/\A(\d{1,2})px\z/, 1]&.to_i) && "#{size.clamp(12, 48)}px"
      when "text-align" then value if ALIGN.include?(value)
      end
    end

    # Browsers write colours as rgb(1, 2, 3).
    def hex(value)
      parts = value.to_s.match(/\Argb\((\d{1,3}),\s*(\d{1,3}),\s*(\d{1,3})\)\z/)&.captures
      format("#%02X%02X%02X", *parts.map { |part| part.to_i.clamp(0, 255) }) if parts
    end

    def sanitizer
      @sanitizer ||= Rails::HTML5::SafeListSanitizer.new
    end
  end
end
