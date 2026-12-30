# frozen_string_literal: true

# A playlist or deck given to a group or directly to a person.
class ContentShare < ApplicationRecord
  include ChangesAccess

  ITEMS = %w[Playlist ArucoDeck].freeze
  RIGHTS = %w[view play print].freeze

  belongs_to :grantee, polymorphic: true
  belongs_to :item, polymorphic: true

  validates :item_type, inclusion: { in: ITEMS }
  validates :grantee_type, inclusion: { in: %w[Group User] }
  validates :item_id, uniqueness: { scope: %i[grantee_type grantee_id item_type] }
  validate { errors.add(:base, :nothing_allowed) unless RIGHTS.any? { |right| allows?(right) } }

  before_create { self.position = self.class.where(grantee_type: grantee_type, grantee_id: grantee_id).maximum(:position).to_i + 1 if position.zero? }

  def allows?(right)
    public_send(:"can_#{right}")
  end

  def move(step)
    transaction do
      order = self.class.where(grantee_type: grantee_type, grantee_id: grantee_id).order(:position, :id).lock.pluck(:id)
      from = order.index(id)
      to = (from + step).clamp(0, order.size - 1)
      order.insert(to, order.delete_at(from))
      order.each.with_index(1) { |share_id, place| self.class.where(id: share_id).update_all(position: place) }
    end
    Access.forget
  end
end

# == Schema Information
#
# Table name: content_shares
#
#  id                                  :bigint           not null, primary key
#  can_play                            :boolean          default(TRUE), not null
#  can_print(Download its cards)       :boolean          default(FALSE), not null
#  can_view(Open it and see the songs) :boolean          default(TRUE), not null
#  grantee_type                        :string           not null
#  item_type                           :string           not null
#  position                            :integer          default(0), not null
#  created_at                          :datetime         not null
#  updated_at                          :datetime         not null
#  grantee_id(Group or User)           :bigint           not null
#  item_id(Playlist or ArucoDeck)      :bigint           not null
#
# Indexes
#
#  idx_on_grantee_type_grantee_id_item_type_item_id_c5e64ca82e  (grantee_type,grantee_id,item_type,item_id) UNIQUE
#  index_content_shares_on_item                                 (item_type,item_id)
#
