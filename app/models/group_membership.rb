# frozen_string_literal: true

class GroupMembership < ApplicationRecord
  include ChangesAccess

  belongs_to :group
  belongs_to :user
  belongs_to :role, optional: true
  belongs_to :group_invitation, optional: true

  validates :user_id, uniqueness: { scope: :group_id }
  validate { errors.add(:role, :not_for_groups) if role && !role.for_groups? }
end

# == Schema Information
#
# Table name: group_memberships
#
#  id                  :bigint           not null, primary key
#  created_at          :datetime         not null
#  updated_at          :datetime         not null
#  group_id            :bigint           not null
#  group_invitation_id :bigint
#  role_id             :bigint
#  user_id             :bigint           not null
#
# Indexes
#
#  index_group_memberships_on_group_id_and_user_id  (group_id,user_id) UNIQUE
#  index_group_memberships_on_group_invitation_id   (group_invitation_id)
#  index_group_memberships_on_role_id               (role_id)
#  index_group_memberships_on_user_id               (user_id)
#
# Foreign Keys
#
#  fk_rails_...  (group_id => groups.id)
#  fk_rails_...  (group_invitation_id => group_invitations.id) ON DELETE => nullify
#  fk_rails_...  (role_id => roles.id)
#  fk_rails_...  (user_id => users.id) ON DELETE => cascade
#
