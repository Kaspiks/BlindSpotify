# frozen_string_literal: true

class Group < ApplicationRecord
  include ChangesAccess
  include HasAccessRules

  JOINING = %w[closed invited open].freeze
  IMAGE_TYPES = %w[image/png image/jpeg image/webp].freeze
  IMAGE_LIMIT = 5.megabytes

  belongs_to :joining_role, class_name: "Role", optional: true
  has_many :group_memberships, dependent: :destroy
  has_many :users, through: :group_memberships
  has_many :group_invitations, dependent: :destroy
  has_many :content_shares, -> { order(:position, :id) }, as: :grantee, dependent: :destroy, inverse_of: :grantee
  has_many :access_events, dependent: nil
  has_one_attached :image

  normalizes :name, with: ->(name) { name.squish }

  validates :name, presence: true, uniqueness: { case_sensitive: false }, length: { maximum: 80 }
  validates :description, length: { maximum: 1000 }
  validates :joining, inclusion: { in: JOINING }
  validate :joining_role_is_for_groups
  validate :image_is_usable, if: -> { attachment_changes["image"] }

  scope :active, -> { where(archived_at: nil) }
  scope :archived, -> { where.not(archived_at: nil) }
  scope :open_to_all, -> { active.where(joining: "open") }
  scope :ordered, -> { order(Arel.sql("LOWER(groups.name)")) }

  searchable_text_column :name

  def archived? = archived_at.present?

  def closed? = joining == "closed"

  def open? = joining == "open"

  def member?(user)
    user.present? && group_memberships.exists?(user_id: user.id)
  end

  # The settings and what is shared, not the people or the links.
  def copy
    dup.tap do |other|
      other.archived_at = nil
      other.name = free_name
      access_rules.each { |rule| other.access_rules.build(rule.slice(:permission_id, :effect)) }
      content_shares.each { |share| other.content_shares.build(share.slice(:item_type, :item_id, :position, :can_view, :can_play, :can_print)) }
      other.image.attach(image.blob) if image.attached?
    end
  end

  private

  def free_name
    base = I18n.t("admin.groups.copy_name", name: name).first(70)
    [base, *(2..).lazy.map { |number| "#{base} #{number}" }.first(50)].find { |candidate| !Group.exists?(["LOWER(name) = ?", candidate.downcase]) }
  end

  def joining_role_is_for_groups
    errors.add(:joining_role, :not_for_groups) if joining_role && !joining_role.for_groups?
  end

  def image_is_usable
    blob = image.blob
    errors.add(:image, :unsupported) unless IMAGE_TYPES.include?(blob.content_type)
    errors.add(:image, :too_large) if blob.byte_size > IMAGE_LIMIT
  end
end

# == Schema Information
#
# Table name: groups
#
#  id                                                                           :bigint           not null, primary key
#  archived_at                                                                  :datetime
#  description                                                                  :text
#  joining(closed: admins add people; invited: also with a link; open: anybody) :string           default("invited"), not null
#  name                                                                         :string           not null
#  created_at                                                                   :datetime         not null
#  updated_at                                                                   :datetime         not null
#  joining_role_id(Role inside the group for new members)                       :bigint
#
# Indexes
#
#  index_groups_on_joining_role_id  (joining_role_id)
#  index_groups_on_name             (name) UNIQUE
#
# Foreign Keys
#
#  fk_rails_...  (joining_role_id => roles.id)
#
