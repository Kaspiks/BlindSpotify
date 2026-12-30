# frozen_string_literal: true

# A link that brings people into a group.
#
# The link is "key-signature". The key finds the row; the signature is made with the app's secret, so neither guessing
# nor reading the table gives a working link. The same link can be shown again at any time without storing it, and a new
# key makes the old link useless.
class GroupInvitation < ApplicationRecord
  KEY_LENGTH = 16
  SIGNATURE_LENGTH = 32
  TOKEN = /\A([A-Za-z0-9]{#{KEY_LENGTH}})-(\h{#{SIGNATURE_LENGTH}})\z/

  belongs_to :group, optional: true
  belongs_to :created_by, class_name: "User", optional: true
  belongs_to :role, optional: true
  has_many :group_invitation_uses, -> { order(created_at: :desc) }, dependent: :destroy
  has_many :people, through: :group_invitation_uses, source: :user

  before_validation :renew_key, on: :create

  normalizes :name, with: ->(name) { name.squish.presence }
  normalizes :emails, with: ->(emails) { emails.map { |email| email.to_s.strip.downcase }.compact_blank.uniq }

  validates :name, length: { maximum: 80 }
  validates :max_uses, numericality: { only_integer: true, in: 1..100_000 }, allow_nil: true
  validate :emails_look_right
  validate { errors.add(:role, :not_for_groups) if role && !role.for_groups? }
  validate(on: :create) { errors.add(:expires_at, :in_the_past) if expires_at&.past? }
  validate { errors.add(:role, :not_for_groups) if role && group_id.nil? && group.nil? }
  validate(on: :create) { errors.add(:base, :closed_group) if group&.closed? || group&.archived? }

  scope :newest_first, -> { order(created_at: :desc, id: :desc) }
  scope :general, -> { where(group_id: nil) }
  scope :usable, lambda {
    where(revoked_at: nil).where("expires_at IS NULL OR expires_at > ?", Time.current).where("max_uses IS NULL OR uses_count < max_uses")
                          .where("group_id IS NULL OR group_id IN (?)", Group.active.where.not(joining: "closed").select(:id))
  }

  class << self
    def find_by_token(token)
      key, signature = token.to_s.match(TOKEN)&.captures
      return unless key

      genuine = ActiveSupport::SecurityUtils.secure_compare(signature, sign(key))
      find_by(key: key) if genuine
    end

    def sign(key)
      secret = Rails.application.key_generator.generate_key("group invitation", 32)
      OpenSSL::HMAC.hexdigest("SHA256", secret, key).first(SIGNATURE_LENGTH)
    end
  end

  def token
    "#{key}-#{self.class.sign(key)}"
  end

  # Lets somebody make an account, without a group.
  def general? = group_id.nil? && group.nil?

  # Why the link did not work at that time, or nil.
  def state(at: Time.current)
    return :revoked if revoked_at? || !maker_may_invite?
    return :expired if expires_at && expires_at <= at
    return :used_up if max_uses && uses_count >= max_uses

    :closed if group&.archived? || group&.closed?
  end

  def usable? = state.nil?

  def for?(user)
    emails.empty? || (user.confirmed? && for_address?(user.email))
  end

  def for_address?(email)
    emails.empty? || emails.include?(email.to_s.strip.downcase)
  end

  def revoke!
    update!(revoked_at: Time.current) unless revoked_at?
  end

  # A new link with the same settings; the old one stops.
  def regenerate!
    renew_key
    update!(revoked_at: nil)
  end

  private

  def renew_key
    self.key = SecureRandom.alphanumeric(KEY_LENGTH)
  end

  # The links of somebody who may not invite any more, or who left the group, stop with them.
  def maker_may_invite?
    return true if created_by.nil?

    general? ? Access.for(created_by).can?("users.invite_new") : Access.for(created_by).can?("users.invite", group: group)
  end

  def emails_look_right
    wrong = emails.grep_v(Devise.email_regexp)
    errors.add(:emails, :wrong, list: wrong.first(3).to_sentence) if wrong.any?
    errors.add(:emails, :too_many) if emails.size > 500
  end
end

# == Schema Information
#
# Table name: group_invitations
#
#  id                                                                                :bigint           not null, primary key
#  emails(Empty: anybody with the link)                                              :string           default([]), not null, is an Array
#  expires_at                                                                        :datetime
#  key(Half of the link; the other half is signed, so the table alone opens nothing) :string           not null
#  max_uses(Empty: no limit)                                                         :integer
#  name                                                                              :string
#  revoked_at                                                                        :datetime
#  uses_count                                                                        :integer          default(0), not null
#  created_at                                                                        :datetime         not null
#  updated_at                                                                        :datetime         not null
#  created_by_id                                                                     :bigint
#  group_id                                                                          :bigint
#  role_id                                                                           :bigint
#
# Indexes
#
#  index_group_invitations_on_created_by_id  (created_by_id)
#  index_group_invitations_on_group_id       (group_id)
#  index_group_invitations_on_key            (key) UNIQUE
#  index_group_invitations_on_role_id        (role_id)
#
# Foreign Keys
#
#  fk_rails_...  (created_by_id => users.id) ON DELETE => nullify
#  fk_rails_...  (group_id => groups.id)
#  fk_rails_...  (role_id => roles.id)
#
