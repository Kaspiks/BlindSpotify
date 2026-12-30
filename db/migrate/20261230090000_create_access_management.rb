# frozen_string_literal: true

class CreateAccessManagement < ActiveRecord::Migration[8.0]
  def up
    change_table :roles, bulk: true do |t|
      t.boolean :is_default, null: false, default: false, comment: "What people without a role of their own may do"
      t.boolean :for_groups, null: false, default: false, comment: "Can be given to a member of a group, for that group"
    end
    add_index :roles, :is_default, unique: true, where: "is_default"

    create_table :tiers do |t|
      t.string :name, null: false, index: { unique: true }
      t.text :description
      t.boolean :is_default, null: false, default: false, comment: "For people without a subscription, or after it ended"
      t.jsonb :limits, null: false, default: {}, comment: "How much of something is included; a missing one has no limit"
      t.timestamps
    end
    add_index :tiers, :is_default, unique: true, where: "is_default"

    create_table :permissions_tiers, id: false do |t|
      t.references :permission, null: false, foreign_key: true
      t.references :tier, null: false, foreign_key: true
      t.index [:tier_id, :permission_id], unique: true
    end

    create_table :groups do |t|
      t.string :name, null: false, index: { unique: true }
      t.text :description
      t.string :joining, null: false, default: "invited", comment: "closed: admins add people; invited: also with a link; open: anybody"
      t.references :joining_role, foreign_key: { to_table: :roles }, comment: "Role inside the group for new members"
      t.datetime :archived_at
      t.timestamps
    end

    create_table :group_invitations do |t|
      t.references :group, null: false, foreign_key: true
      t.references :created_by, foreign_key: { to_table: :users, on_delete: :nullify }
      t.references :role, foreign_key: true
      t.string :key, null: false, index: { unique: true }, comment: "Half of the link; the other half is signed, so the table alone opens nothing"
      t.string :name
      t.string :emails, array: true, null: false, default: [], comment: "Empty: anybody with the link"
      t.integer :max_uses, comment: "Empty: no limit"
      t.integer :uses_count, null: false, default: 0
      t.datetime :expires_at
      t.datetime :revoked_at
      t.timestamps
    end

    create_table :group_invitation_uses do |t|
      t.references :group_invitation, null: false, foreign_key: true
      t.references :user, null: false, foreign_key: { on_delete: :cascade }
      t.datetime :created_at, null: false
      t.index [:group_invitation_id, :user_id], unique: true
    end

    create_table :group_memberships do |t|
      t.references :group, null: false, foreign_key: true, index: false
      t.references :user, null: false, foreign_key: { on_delete: :cascade }
      t.references :role, foreign_key: true
      t.references :group_invitation, foreign_key: { on_delete: :nullify }
      t.timestamps
      t.index [:group_id, :user_id], unique: true
    end

    create_table :access_rules do |t|
      t.references :subject, polymorphic: true, null: false, index: false, comment: "Group or User"
      t.references :permission, null: false, foreign_key: true
      t.string :effect, null: false, comment: "allow, override (also outside the tier) or deny (always wins)"
      t.timestamps
      t.index [:subject_type, :subject_id, :permission_id], unique: true
    end

    create_table :content_shares do |t|
      t.references :grantee, polymorphic: true, null: false, index: false, comment: "Group or User"
      t.references :item, polymorphic: true, null: false, comment: "Playlist or ArucoDeck"
      t.integer :position, null: false, default: 0
      t.boolean :can_view, null: false, default: true, comment: "Open it and see the songs"
      t.boolean :can_play, null: false, default: true
      t.boolean :can_print, null: false, default: false, comment: "Download its cards"
      t.timestamps
      t.index [:grantee_type, :grantee_id, :item_type, :item_id], unique: true
    end

    create_table :access_events do |t|
      t.string :action, null: false
      t.references :actor, foreign_key: { to_table: :users, on_delete: :nullify }
      t.references :user, foreign_key: { on_delete: :nullify }, comment: "Who it happened to"
      t.references :group, foreign_key: { on_delete: :nullify }
      t.jsonb :details, null: false, default: {}, comment: "Names as they were, so the history can be read after something is deleted"
      t.datetime :created_at, null: false, index: true
    end

    change_table :users, bulk: true do |t|
      t.references :tier, foreign_key: true
      t.datetime :tier_ends_at, comment: "Empty: no end. After it the default tier counts"
      t.datetime :suspended_at
      t.string :invitation_key, comment: "The invitation they signed up with, used once their address is verified"
    end

    # Until now everybody could start a room with any playlist, except the ones made from uploaded songs.
    add_column :playlists, :shared, :boolean, null: false, default: true, comment: "Everybody can play it, not only the owner and those it was shared with"
    execute "UPDATE playlists SET shared = FALSE WHERE full_song_import"
    add_column :aruco_decks, :shared, :boolean, null: false, default: true, comment: "Anybody with a card can play it, not only those it was shared with"

    add_column :playlists, :card_front, :string, null: false, default: "info", comment: "Front of the printed cards: info, or marker_info for an ArUco marker with the info"
    add_column :aruco_decks, :card_front, :string, null: false, default: "marker", comment: "marker, or marker_info for an ArUco marker with the info of the song"

    keep_what_people_can_do_today
  end

  def down
    remove_columns :playlists, :shared, :card_front
    remove_columns :aruco_decks, :shared, :card_front
    change_table :users, bulk: true do |t|
      t.remove_references :tier, foreign_key: true
      t.remove :tier_ends_at, :suspended_at, :invitation_key
    end
    drop_table :access_events
    drop_table :content_shares
    drop_table :access_rules
    drop_table :group_memberships
    drop_table :group_invitation_uses
    drop_table :group_invitations
    drop_table :groups
    drop_table :permissions_tiers
    drop_table :tiers
    change_table(:roles, bulk: true) { |t| t.remove :is_default, :for_groups }
  end

  private

  # Roles existed before, but nothing asked for them. From now on they count, so a role that somebody has also gets
  # everything that person could do yesterday.
  def keep_what_people_can_do_today
    [Role, Permission, User].each(&:reset_column_information)
    { "playlists/view" => "playlists.view", "playlists/create" => "playlists.import_deezer", "playlists/delete" => "playlists.delete" }.each do |old, new|
      execute "UPDATE permissions SET code = #{quote(new)} WHERE code = #{quote(old)} AND NOT EXISTS (SELECT 1 FROM permissions WHERE code = #{quote(new)})"
    end
    before = Role.pluck(:name)
    Access::Setup.call

    in_use = User.where(admin: false).where.not(role_id: nil).distinct.pluck(:role_id)
    Role.where(name: before).find_each do |role|
      added = role.name == "administrator" ? Permission.all : (Role.default.permissions if in_use.include?(role.id))
      role.permissions |= added.to_a if added
    end
  end
end
