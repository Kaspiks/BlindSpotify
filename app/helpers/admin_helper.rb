# frozen_string_literal: true

module AdminHelper
  # Playlists and decks for a select, without those that are shared already: [label, "Playlist-12"], in two parts.
  def shareable_items(except: [])
    taken = except.group_by(&:item_type).transform_values { |shares| shares.map(&:item_id) }
    { t("admin.access.playlists") => Playlist.completed.where.not(id: taken["Playlist"]), t("admin.access.decks") => ArucoDeck.where.not(id: taken["ArucoDeck"]) }
      .transform_values { |items| items.order(:name).map { |item| [item.name, "#{item.class.name}-#{item.id}"] } }.reject { |_, items| items.empty? }
  end

  # One line of the history. The names in it are the ones from that day.
  def access_event_text(event)
    details = event.details.symbolize_keys
    words = Hash.new("").merge(by: t("admin.access.app_itself"), user: "", group: "", link: t("admin.invitations.unnamed").downcase, role: t("admin.groups.no_role").downcase,
                               from: t("admin.groups.no_role").downcase, to: t("admin.groups.no_role").downcase, item: "", name: "", members: 0).merge(details)
    words[:to_whom] = details[:user] || details[:group]
    words[:rights] = Array(details[:rights]).map { |right| t("admin.access.rights.#{right}").downcase }.to_sentence
    words[:rules] = details[:rules].to_h.map { |code, effect| "#{Access::Registry.permission(code)&.name || code}: #{t(effect ? "admin.access.effects.#{effect}" : "admin.access.effects.cleared")}" }.join("; ")
    words[:until] = details[:until] ? t("admin.access.until", date: l(Date.iso8601(details[:until]), format: :long)) : ""
    t("admin.access.events.#{event.action}", **words, default: event.action.humanize)
  end

  MARKER = %w[1011 0100 0110 1001].freeze

  # A drawing of an ArUco marker for the picture of a card. It is no real one.
  def inline_marker
    cells = MARKER.each_with_index.flat_map { |row, y| row.chars.each_with_index.filter_map { |cell, x| "M#{x + 1} #{y + 1}h1v1h-1z" if cell == "1" } }
    tag.svg(tag.path(d: "M0 0h6v6h-6z#{cells.join}", "fill-rule": "evenodd"), viewBox: "0 0 6 6", class: "front-choice-marker")
  end

  # "qr_default_size" becomes "QR default size".
  def setting_label(name)
    name.to_s.humanize.gsub(/\b(url|qr|mb|api|id)\b/i, &:upcase)
  end
end
