# frozen_string_literal: true

module Admin
  # Everything the editor needs, for a template or a newsletter.
  class EmailEditorPresenter < ApplicationPresenter
    ICONS = {
      "heading" => "heading", "text" => "align-left", "image" => "photo", "banner" => "layout-navbar", "button" => "rectangle",
      "divider" => "minus", "spacer" => "arrows-vertical", "feature" => "layout-list", "characters" => "user"
    }.freeze
    # What a new block has in it.
    FRESH = {
      "heading" => { "level" => "2" }, "button" => { "tone" => "drums" }, "banner" => { "tone" => "bass" }, "feature" => { "side" => "left" },
      "spacer" => { "size" => 24 }, "image" => { "width" => 100 }, "characters" => { "seed" => "BlindJam" }
    }.freeze
    OUR_PICTURES = %w[newsletter subscribe tv cards timeline feature-timeline feature-tv feature-cards].freeze

    attr_reader :record

    def initialize(record:)
      super()
      @record = record
    end

    def newsletter?
      record.is_a?(NewsletterCampaign)
    end

    def save_path
      newsletter? ? url_helpers.admin_newsletter_path(record) : url_helpers.admin_email_template_path(record)
    end

    def preview_path
      newsletter? ? url_helpers.preview_admin_newsletter_path(record) : url_helpers.preview_admin_email_template_path(record)
    end

    def back
      newsletter? ? [t_context(".back.newsletter"), url_helpers.admin_newsletter_path(record)] : [t_context(".back.template"), url_helpers.admin_email_templates_path]
    end

    def data
      {
        blocks: record.blocks,
        lockVersion: record.lock_version,
        fresh: ICONS.keys.index_with { |type| ::Newsletters::BlockCleaner.call([{ "type" => type }.merge(FRESH.fetch(type, {}))]).first },
        saved: NewsletterSavedBlock.order(:name).as_json(only: %i[id name block]),
        names: ICONS.keys.index_with { |type| block_name(type) },
        paths: {
          save: save_path, preview: url_helpers.admin_email_previews_path, images: url_helpers.admin_email_images_path, savedBlocks: url_helpers.admin_email_saved_blocks_path
        },
        words: I18n.t("admin.email_editor.words")
      }
    end

    def block_types
      ICONS.map { |type, icon| [type, block_name(type), icon] }
    end

    def block_name(type)
      I18n.t("admin.email_editor.blocks.#{type}")
    end

    def pictures
      own = NewsletterImage.order(created_at: :desc).limit(40).map(&:path)
      own + OUR_PICTURES.map { |name| "/email/#{name}.png" }
    end

    def tones(names = EmailHelper::EMAIL_TONES.keys)
      names.map { |name| [name, I18n.t("admin.email_editor.tones.#{name}"), EmailHelper::EMAIL_TONES.dig(name, :background)] }
    end
  end
end
