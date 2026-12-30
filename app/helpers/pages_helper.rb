# frozen_string_literal: true

# Small pieces shared by the home, account, playlist and solo game pages.
module PagesHelper
  GAME_TAGS = { 'active' => 'tag-busy', 'completed' => 'tag-good' }.freeze
  PLAYBACK_TEXTS = %w[loading_track loading_preview opening_spotify external_hint error_resolve error_preview
                      error_network error_spotify resume_message manual_hint].freeze

  # Everything the playback-host controller needs to play one song.
  def playback_host_data(track, game_id:)
    texts = PLAYBACK_TEXTS.to_h { |key| ["playback_host_#{key}_value", t("games.track_card.playback.#{key}")] }
    { controller: 'playback-host', playback_host_resolve_url_value: track_playback_path(track.token),
      playback_host_game_id_value: game_id.to_s }.merge(texts)
  end

  # The error under a field. Point the field at it with aria-describedby="<id>".
  def field_error(object, attribute, id:)
    message = object.errors[attribute].first
    tag.p(object.errors.full_message(attribute, message), id: id, class: 'field-error') if message
  end

  # Ties a field to its hint and its error for screen readers.
  def field_aria(object, attribute, id:, hint: nil)
    wrong = object.errors[attribute].any?
    { "aria-invalid": (true if wrong), "aria-describedby": [hint, ("#{id}-error" if wrong)].compact.join(' ').presence }
  end

  def song_count(count)
    t('rooms.new.song_count', count: count)
  end

  def game_tag(status, label)
    tag.span(label, class: class_names('tag', GAME_TAGS[status.to_s]))
  end

  def group_picture(group, class: nil)
    url = rails_blob_path(group.image, disposition: "inline", only_path: true) if group.image.attached?
    cover(url, seed: "group#{group.id}", class: binding.local_variable_get(:class))
  end

  # A button that copies a link. Uses clipboard_controller.js.
  def copy_link_button(url, label, **options)
    key = tag.button(type: "button", class: "btn btn-sm btn-quiet", **options) do
      icon("copy", width: 18, height: 18, "aria-hidden": true) + tag.span(label, data: { clipboard_target: "label" }, "aria-live": "polite")
    end
    tag.span(key, data: { controller: "clipboard", action: "click->clipboard#copy", clipboard_text_value: url, clipboard_label_value: label,
                          clipboard_success_message_value: t("access.copied") })
  end

  # The link to the groups is only there for people who are in one or could join one.
  def groups_to_see?
    return @groups_to_see if defined?(@groups_to_see)

    access = Access.for(current_user)
    @groups_to_see = access.groups.any? || (access.can?("groups.join") && Group.open_to_all.exists?)
  end

  # A name to show.
  def short_name(user)
    user.nickname || user.display_name
  end

  # A Jammer that only decorates, so screen readers skip it.
  def peeker(seed, mood: 'idle', class: nil)
    tag.span(jammer(seed, mood: mood),
             class: class_names('peeker', binding.local_variable_get(:class)),
             data: { seed: seed }, 'aria-hidden': true)
  end

  # The signed-in player's own Jammer. Same seed as in rooms: the name they join with by default.
  def own_jammer_seed(user = current_user)
    user&.nickname.to_s.strip.downcase.presence || 'player'
  end
end
