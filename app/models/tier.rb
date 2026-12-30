# frozen_string_literal: true

# What a subscription includes. It never allows anything by itself: a role, a group or a person's own setting does that.
class Tier < ApplicationRecord
  include ChangesAccess
  include DefaultChoice

  has_and_belongs_to_many :permissions
  has_many :users, dependent: :restrict_with_error

  validates :name, presence: true, uniqueness: true, length: { maximum: 80 }
  validates :description, length: { maximum: 500 }
  validate :limits_are_known

  scope :ordered, -> { order(is_default: :desc, name: :asc) }

  def includes?(code)
    permissions.any? { |permission| permission.code == code }
  end

  def limits=(amounts)
    super(amounts.to_h.filter_map { |key, amount| [key.to_s, amount.is_a?(String) ? Integer(amount, 10, exception: false) || amount : amount] if amount.present? }.to_h)
  end

  private

  def limits_are_known
    limits.each do |key, amount|
      errors.add(:base, :limit, name: Access::Registry.limits.fetch(key, key)) unless Access::Registry.limits.key?(key) && amount.is_a?(Integer) && amount.between?(0, 1_000_000)
    end
  end
end

# == Schema Information
#
# Table name: tiers
#
#  id                                                                    :bigint           not null, primary key
#  description                                                           :text
#  is_default(For people without a subscription, or after it ended)      :boolean          default(FALSE), not null
#  limits(How much of something is included; a missing one has no limit) :jsonb            not null
#  name                                                                  :string           not null
#  created_at                                                            :datetime         not null
#  updated_at                                                            :datetime         not null
#
# Indexes
#
#  index_tiers_on_is_default  (is_default) UNIQUE WHERE is_default
#  index_tiers_on_name        (name) UNIQUE
#
