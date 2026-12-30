# frozen_string_literal: true

# One song that chosen groups can try with everything the paid tier will have, and newsletters for chosen groups.
class CreateTesterDemo < ActiveRecord::Migration[8.0]
  def up
    create_table :song_demos do |t|
      t.references :track, foreign_key: { on_delete: :nullify }
      t.boolean :enabled, null: false, default: false
      t.string :note, null: false, default: "", comment: "A few words from the owner, shown above the song"
      t.timestamps
    end

    # Its own column, so a newsletter for a group that is deleted later never turns into one for everybody.
    add_column :newsletter_campaigns, :audience, :string, null: false, default: "everybody", comment: "everybody or groups"
    create_table :newsletter_campaign_groups, id: false do |t|
      t.references :campaign, null: false, index: false, foreign_key: { to_table: :newsletter_campaigns, on_delete: :cascade }
      t.references :group, null: false, foreign_key: { on_delete: :cascade }
      t.index %i[campaign_id group_id], unique: true
    end

    NewsletterCampaign.reset_column_information
    Access::Setup.call
    starter = Newsletters::StarterBlocks::ALL["spotify_preview"]
    NewsletterTemplate.create!(starter.slice(:name, :subject, :preheader, :blocks)) if starter
  end

  def down
    drop_table :newsletter_campaign_groups
    remove_column :newsletter_campaigns, :audience
    drop_table :song_demos
  end
end
