# frozen_string_literal: true

class AddEmailVerificationAndNewsletter < ActiveRecord::Migration[8.0]
  def up
    change_table :users, bulk: true do |t|
      t.string :confirmation_token
      t.datetime :confirmed_at
      t.datetime :confirmation_sent_at
      t.string :unconfirmed_email, comment: "New address that waits for its own verification"
      t.string :reset_password_token
      t.datetime :reset_password_sent_at
      t.integer :failed_attempts, default: 0, null: false
      t.datetime :locked_at
      t.index :confirmation_token, unique: true
      t.index :reset_password_token, unique: true
    end
    # Accounts from before verification existed keep working.
    execute "UPDATE users SET confirmed_at = created_at"

    create_table :newsletter_subscribers do |t|
      t.string :email, null: false, index: { unique: true }
      t.string :source, comment: "Where the person asked for it: home, page or sign_up"
      t.datetime :confirmed_at
      t.datetime :confirmation_sent_at
      t.datetime :unsubscribed_at
      t.timestamps
    end
  end

  def down
    drop_table :newsletter_subscribers
    change_table :users, bulk: true do |t|
      t.remove :confirmation_token, :confirmed_at, :confirmation_sent_at, :unconfirmed_email, :reset_password_token,
               :reset_password_sent_at, :failed_attempts, :locked_at
    end
  end
end
