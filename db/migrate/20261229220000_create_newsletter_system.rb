# frozen_string_literal: true

class CreateNewsletterSystem < ActiveRecord::Migration[8.0]
  def change
    change_table :newsletter_subscribers, bulk: true do |t|
      # Why nobody writes to them any more: they left, their inbox does not exist, or they called it spam.
      t.string :stop_reason
    end

    create_table :newsletter_templates do |t|
      t.string :name, null: false
      t.string :subject, null: false, default: ""
      t.string :preheader, null: false, default: ""
      t.jsonb :blocks, null: false, default: []
      t.integer :lock_version, null: false, default: 0
      t.timestamps
    end

    create_table :newsletter_saved_blocks do |t|
      t.string :name, null: false
      t.jsonb :block, null: false
      t.timestamps
    end

    create_table :newsletter_images do |t|
      t.string :token, null: false, index: { unique: true }
      t.string :extension, null: false
      t.timestamps
    end

    create_table :newsletter_campaigns do |t|
      t.string :name, null: false
      t.string :subject, null: false, default: ""
      t.string :preheader, null: false, default: ""
      t.jsonb :blocks, null: false, default: []
      t.string :sender_name, null: false
      t.string :sender_email, null: false
      t.boolean :tracking, null: false, default: true
      t.string :status, null: false, default: "draft", index: true
      t.datetime :scheduled_at
      t.string :time_zone, null: false, default: "UTC"
      t.string :repeats, null: false, default: "never"
      # Every sending of a repeating newsletter is a row of its own, with its own numbers.
      t.references :first_campaign, foreign_key: { to_table: :newsletter_campaigns, on_delete: :nullify }
      t.datetime :repeats_since
      t.datetime :started_at
      t.datetime :finished_at
      # One worker at a time sends a campaign, and a worker that died loses its turn.
      t.datetime :lease_until
      t.datetime :retry_at
      t.string :problem
      t.integer :lock_version, null: false, default: 0
      t.timestamps
      t.index [:first_campaign_id, :scheduled_at], unique: true, name: "index_newsletter_campaigns_once_per_repeat"
    end

    create_table :newsletter_deliveries do |t|
      t.references :campaign, null: false, foreign_key: { to_table: :newsletter_campaigns, on_delete: :cascade }, index: false
      t.references :subscriber, foreign_key: { to_table: :newsletter_subscribers, on_delete: :nullify }
      t.string :status, null: false, default: "pending"
      t.integer :attempts, null: false, default: 0
      t.string :provider_id, index: true
      t.string :error
      t.datetime :claimed_at
      t.datetime :sent_at
      t.datetime :delivered_at
      t.datetime :bounced_at
      t.datetime :complained_at
      t.datetime :opened_at
      t.datetime :clicked_at
      t.timestamps
      # Nobody gets the same newsletter twice.
      t.index [:campaign_id, :subscriber_id], unique: true
      t.index [:campaign_id, :status]
    end
  end
end
