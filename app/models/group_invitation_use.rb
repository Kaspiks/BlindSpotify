# frozen_string_literal: true

class GroupInvitationUse < ApplicationRecord
  belongs_to :group_invitation
  belongs_to :user
end

# == Schema Information
#
# Table name: group_invitation_uses
#
#  id                  :bigint           not null, primary key
#  created_at          :datetime         not null
#  group_invitation_id :bigint           not null
#  user_id             :bigint           not null
#
# Indexes
#
#  index_group_invitation_uses_on_group_invitation_id              (group_invitation_id)
#  index_group_invitation_uses_on_group_invitation_id_and_user_id  (group_invitation_id,user_id) UNIQUE
#  index_group_invitation_uses_on_user_id                          (user_id)
#
# Foreign Keys
#
#  fk_rails_...  (group_invitation_id => group_invitations.id)
#  fk_rails_...  (user_id => users.id) ON DELETE => cascade
#
