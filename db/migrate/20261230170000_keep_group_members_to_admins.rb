# frozen_string_literal: true

# Only admins see who is in a group, so there is no permission for it any more.
class KeepGroupMembersToAdmins < ActiveRecord::Migration[8.0]
  def up
    gone = "(SELECT id FROM permissions WHERE code = 'groups.manage')"
    %w[access_rules permissions_roles permissions_tiers].each { |table| execute "DELETE FROM #{table} WHERE permission_id IN #{gone}" }
    execute "DELETE FROM permissions WHERE code = 'groups.manage'"
    execute "UPDATE roles SET description = 'Invites people to a group.' WHERE description = 'Invites people to a group and manages its members.'"
  end

  def down; end
end
