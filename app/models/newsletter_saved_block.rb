# frozen_string_literal: true

# A block kept for later, to put into any newsletter.
class NewsletterSavedBlock < ApplicationRecord
  normalizes :name, with: ->(name) { name.to_s.squish }
  validates :name, presence: true, length: { maximum: 60 }
  validates :block, presence: true

  def block=(value)
    super(Newsletters::BlockCleaner.call([value]).first)
  end
end

# == Schema Information
#
# Table name: newsletter_saved_blocks
#
#  id         :bigint           not null, primary key
#  block      :jsonb            not null
#  name       :string           not null
#  created_at :datetime         not null
#  updated_at :datetime         not null
#
