# frozen_string_literal: true

class Permission < ApplicationRecord
  include ChangesAccess

  has_and_belongs_to_many :roles
  has_and_belongs_to_many :tiers
  has_many :access_rules, dependent: :destroy

  validates :code, presence: true, uniqueness: true
  validates :description, presence: true

  scope :ordered, -> { order(:code) }

  searchable_text_column :code
  searchable_text_column :description

  def to_s
    code
  end

  # The name shown to people, from config/access.yml.
  def label
    Access::Registry.permission(code)&.name || description
  end
end

# == Schema Information
#
# Table name: permissions
#
#  id          :bigint           not null, primary key
#  code        :string           not null
#  description :text             not null
#  created_at  :datetime         not null
#  updated_at  :datetime         not null
#
# Indexes
#
#  index_permissions_on_code  (code) UNIQUE
#
