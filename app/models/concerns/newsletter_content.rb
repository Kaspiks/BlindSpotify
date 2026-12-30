# frozen_string_literal: true

# What templates and campaigns share: a name, a subject, a preview text and a list of blocks.
module NewsletterContent
  extend ActiveSupport::Concern

  included do
    normalizes :name, :subject, :preheader, with: ->(text) { text.to_s.gsub(/[[:cntrl:]]/, " ").squish }
    validates :name, presence: true, length: { maximum: 120 }
    validates :subject, :preheader, length: { maximum: 200 }
  end

  # Only blocks we know, with only the fields and the HTML they may have.
  def blocks=(value)
    super(Newsletters::BlockCleaner.call(value))
  end

  def content
    { subject: subject, preheader: preheader, blocks: blocks }
  end
end
