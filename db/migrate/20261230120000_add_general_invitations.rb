# frozen_string_literal: true

# An invitation without a group lets somebody make an account and nothing more. Sign-up starts as invite only.
class AddGeneralInvitations < ActiveRecord::Migration[8.0]
  def up
    change_column_null :group_invitations, :group_id, true
    Access::Setup.call
  end

  def down
    execute "UPDATE group_memberships SET group_invitation_id = NULL WHERE group_invitation_id IN (SELECT id FROM group_invitations WHERE group_id IS NULL)"
    execute "DELETE FROM group_invitation_uses WHERE group_invitation_id IN (SELECT id FROM group_invitations WHERE group_id IS NULL)"
    execute "DELETE FROM group_invitations WHERE group_id IS NULL"
    change_column_null :group_invitations, :group_id, false
  end
end
