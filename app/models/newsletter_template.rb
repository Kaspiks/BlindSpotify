# frozen_string_literal: true

# A saved newsletter to start new ones from.
class NewsletterTemplate < ApplicationRecord
  include NewsletterContent

  scope :recent, -> { order(updated_at: :desc) }

  def copy!
    self.class.create!(name: I18n.t("admin.newsletters.copy_of", name: name).truncate(120), **content)
  end
end

# == Schema Information
#
# Table name: newsletter_templates
#
#  id           :bigint           not null, primary key
#  blocks       :jsonb            not null
#  lock_version :integer          default(0), not null
#  name         :string           not null
#  preheader    :string           default(""), not null
#  subject      :string           default(""), not null
#  created_at   :datetime         not null
#  updated_at   :datetime         not null
#
