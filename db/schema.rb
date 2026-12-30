# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.0].define(version: 2026_12_30_200000) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"

  create_table "access_events", force: :cascade do |t|
    t.string "action", null: false
    t.bigint "actor_id"
    t.bigint "user_id", comment: "Who it happened to"
    t.bigint "group_id"
    t.jsonb "details", default: {}, null: false, comment: "Names as they were, so the history can be read after something is deleted"
    t.datetime "created_at", null: false
    t.index ["actor_id"], name: "index_access_events_on_actor_id"
    t.index ["created_at"], name: "index_access_events_on_created_at"
    t.index ["group_id"], name: "index_access_events_on_group_id"
    t.index ["user_id"], name: "index_access_events_on_user_id"
  end

  create_table "access_rules", force: :cascade do |t|
    t.string "subject_type", null: false
    t.bigint "subject_id", null: false, comment: "Group or User"
    t.bigint "permission_id", null: false
    t.string "effect", null: false, comment: "allow, override (also outside the tier) or deny (always wins)"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["permission_id"], name: "index_access_rules_on_permission_id"
    t.index ["subject_type", "subject_id", "permission_id"], name: "idx_on_subject_type_subject_id_permission_id_c32a5fb9ff", unique: true
  end

  create_table "active_storage_attachments", force: :cascade do |t|
    t.string "name", null: false
    t.string "record_type", null: false
    t.bigint "record_id", null: false
    t.bigint "blob_id", null: false
    t.datetime "created_at", null: false
    t.index ["blob_id"], name: "index_active_storage_attachments_on_blob_id"
    t.index ["record_type", "record_id", "name", "blob_id"], name: "index_active_storage_attachments_uniqueness", unique: true
  end

  create_table "active_storage_blobs", force: :cascade do |t|
    t.string "key", null: false
    t.string "filename", null: false
    t.string "content_type"
    t.text "metadata"
    t.string "service_name", null: false
    t.bigint "byte_size", null: false
    t.string "checksum"
    t.datetime "created_at", null: false
    t.index ["key"], name: "index_active_storage_blobs_on_key", unique: true
  end

  create_table "active_storage_variant_records", force: :cascade do |t|
    t.bigint "blob_id", null: false
    t.string "variation_digest", null: false
    t.index ["blob_id", "variation_digest"], name: "index_active_storage_variant_records_uniqueness", unique: true
  end

  create_table "aruco_deck_slots", force: :cascade do |t|
    t.bigint "aruco_deck_id", null: false
    t.integer "position", null: false
    t.bigint "track_id", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["aruco_deck_id", "position"], name: "index_aruco_deck_slots_on_aruco_deck_id_and_position", unique: true
    t.index ["aruco_deck_id"], name: "index_aruco_deck_slots_on_aruco_deck_id"
    t.index ["track_id"], name: "index_aruco_deck_slots_on_track_id"
  end

  create_table "aruco_decks", force: :cascade do |t|
    t.bigint "playlist_id"
    t.string "name", null: false
    t.integer "slots_count", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "qr_status", default: "pending", null: false
    t.integer "qr_generated_count", default: 0, null: false
    t.text "qr_error"
    t.boolean "shared", default: true, null: false, comment: "Anybody with a card can play it, not only those it was shared with"
    t.index ["playlist_id"], name: "index_aruco_decks_on_playlist_id"
  end

  create_table "classification_values", force: :cascade do |t|
    t.bigint "classification_id", null: false
    t.string "value", null: false
    t.text "description"
    t.integer "sort_order", default: 0, null: false
    t.boolean "active", default: true, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["classification_id", "value"], name: "index_classification_values_on_classification_id_and_value", unique: true
    t.index ["classification_id"], name: "index_classification_values_on_classification_id"
  end

  create_table "classifications", force: :cascade do |t|
    t.string "name", null: false
    t.string "code", null: false
    t.text "description"
    t.boolean "active", default: true, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["code"], name: "index_classifications_on_code", unique: true
    t.index ["name"], name: "index_classifications_on_name", unique: true
  end

  create_table "content_shares", force: :cascade do |t|
    t.string "grantee_type", null: false
    t.bigint "grantee_id", null: false, comment: "Group or User"
    t.string "item_type", null: false
    t.bigint "item_id", null: false, comment: "Playlist or ArucoDeck"
    t.integer "position", default: 0, null: false
    t.boolean "can_view", default: true, null: false, comment: "Open it and see the songs"
    t.boolean "can_play", default: true, null: false
    t.boolean "can_print", default: false, null: false, comment: "Download its cards"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["grantee_type", "grantee_id", "item_type", "item_id"], name: "idx_on_grantee_type_grantee_id_item_type_item_id_c5e64ca82e", unique: true
    t.index ["item_type", "item_id"], name: "index_content_shares_on_item"
  end

  create_table "games", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.bigint "playlist_id", null: false
    t.string "status", default: "active", null: false
    t.integer "current_track_index", default: 0
    t.integer "tracks_played", default: 0
    t.integer "tracks_revealed", default: 0
    t.jsonb "track_order", default: []
    t.datetime "started_at"
    t.datetime "completed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "listen_seconds", default: 30, null: false, comment: "0 plays the whole song"
    t.string "mode", default: "classic", null: false, comment: "classic, timeline or year"
    t.integer "target", default: 7, null: false, comment: "Cards that win a timeline or year game"
    t.jsonb "cards", default: [], null: false, comment: "Ids of the songs won as cards"
    t.jsonb "round", comment: "The answer to the current song once its blind is open"
    t.integer "named_right", default: 0, null: false
    t.index ["playlist_id"], name: "index_games_on_playlist_id"
    t.index ["status"], name: "index_games_on_status"
    t.index ["user_id"], name: "index_games_on_user_id"
  end

  create_table "group_invitation_uses", force: :cascade do |t|
    t.bigint "group_invitation_id", null: false
    t.bigint "user_id", null: false
    t.datetime "created_at", null: false
    t.index ["group_invitation_id", "user_id"], name: "index_group_invitation_uses_on_group_invitation_id_and_user_id", unique: true
    t.index ["group_invitation_id"], name: "index_group_invitation_uses_on_group_invitation_id"
    t.index ["user_id"], name: "index_group_invitation_uses_on_user_id"
  end

  create_table "group_invitations", force: :cascade do |t|
    t.bigint "group_id"
    t.bigint "created_by_id"
    t.bigint "role_id"
    t.string "key", null: false, comment: "Half of the link; the other half is signed, so the table alone opens nothing"
    t.string "name"
    t.string "emails", default: [], null: false, comment: "Empty: anybody with the link", array: true
    t.integer "max_uses", comment: "Empty: no limit"
    t.integer "uses_count", default: 0, null: false
    t.datetime "expires_at"
    t.datetime "revoked_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["created_by_id"], name: "index_group_invitations_on_created_by_id"
    t.index ["group_id"], name: "index_group_invitations_on_group_id"
    t.index ["key"], name: "index_group_invitations_on_key", unique: true
    t.index ["role_id"], name: "index_group_invitations_on_role_id"
  end

  create_table "group_memberships", force: :cascade do |t|
    t.bigint "group_id", null: false
    t.bigint "user_id", null: false
    t.bigint "role_id"
    t.bigint "group_invitation_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["group_id", "user_id"], name: "index_group_memberships_on_group_id_and_user_id", unique: true
    t.index ["group_invitation_id"], name: "index_group_memberships_on_group_invitation_id"
    t.index ["role_id"], name: "index_group_memberships_on_role_id"
    t.index ["user_id"], name: "index_group_memberships_on_user_id"
  end

  create_table "groups", force: :cascade do |t|
    t.string "name", null: false
    t.text "description"
    t.string "joining", default: "invited", null: false, comment: "closed: admins add people; invited: also with a link; open: anybody"
    t.bigint "joining_role_id", comment: "Role inside the group for new members"
    t.datetime "archived_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["joining_role_id"], name: "index_groups_on_joining_role_id"
    t.index ["name"], name: "index_groups_on_name", unique: true
  end

  create_table "newsletter_campaign_groups", id: false, force: :cascade do |t|
    t.bigint "campaign_id", null: false
    t.bigint "group_id", null: false
    t.index ["campaign_id", "group_id"], name: "index_newsletter_campaign_groups_on_campaign_id_and_group_id", unique: true
    t.index ["group_id"], name: "index_newsletter_campaign_groups_on_group_id"
  end

  create_table "newsletter_campaigns", force: :cascade do |t|
    t.string "name", null: false
    t.string "subject", default: "", null: false
    t.string "preheader", default: "", null: false
    t.jsonb "blocks", default: [], null: false
    t.string "sender_name", null: false
    t.string "sender_email", null: false
    t.boolean "tracking", default: true, null: false
    t.string "status", default: "draft", null: false
    t.datetime "scheduled_at"
    t.string "time_zone", default: "UTC", null: false
    t.string "repeats", default: "never", null: false
    t.bigint "first_campaign_id"
    t.datetime "repeats_since"
    t.datetime "started_at"
    t.datetime "finished_at"
    t.datetime "lease_until"
    t.datetime "retry_at"
    t.string "problem"
    t.integer "lock_version", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "audience", default: "everybody", null: false, comment: "everybody or groups"
    t.index ["first_campaign_id", "scheduled_at"], name: "index_newsletter_campaigns_once_per_repeat", unique: true
    t.index ["first_campaign_id"], name: "index_newsletter_campaigns_on_first_campaign_id"
    t.index ["status"], name: "index_newsletter_campaigns_on_status"
  end

  create_table "newsletter_deliveries", force: :cascade do |t|
    t.bigint "campaign_id", null: false
    t.bigint "subscriber_id"
    t.string "status", default: "pending", null: false
    t.integer "attempts", default: 0, null: false
    t.string "provider_id"
    t.string "error"
    t.datetime "claimed_at"
    t.datetime "sent_at"
    t.datetime "delivered_at"
    t.datetime "bounced_at"
    t.datetime "complained_at"
    t.datetime "opened_at"
    t.datetime "clicked_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["campaign_id", "status"], name: "index_newsletter_deliveries_on_campaign_id_and_status"
    t.index ["campaign_id", "subscriber_id"], name: "index_newsletter_deliveries_on_campaign_id_and_subscriber_id", unique: true
    t.index ["provider_id"], name: "index_newsletter_deliveries_on_provider_id"
    t.index ["subscriber_id"], name: "index_newsletter_deliveries_on_subscriber_id"
  end

  create_table "newsletter_images", force: :cascade do |t|
    t.string "token", null: false
    t.string "extension", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["token"], name: "index_newsletter_images_on_token", unique: true
  end

  create_table "newsletter_saved_blocks", force: :cascade do |t|
    t.string "name", null: false
    t.jsonb "block", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
  end

  create_table "newsletter_subscribers", force: :cascade do |t|
    t.string "email", null: false
    t.string "source", comment: "Where the person asked for it: home, page or sign_up"
    t.datetime "confirmed_at"
    t.datetime "confirmation_sent_at"
    t.datetime "unsubscribed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "stop_reason"
    t.index ["email"], name: "index_newsletter_subscribers_on_email", unique: true
  end

  create_table "newsletter_templates", force: :cascade do |t|
    t.string "name", null: false
    t.string "subject", default: "", null: false
    t.string "preheader", default: "", null: false
    t.jsonb "blocks", default: [], null: false
    t.integer "lock_version", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
  end

  create_table "permissions", force: :cascade do |t|
    t.string "code", null: false
    t.text "description", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["code"], name: "index_permissions_on_code", unique: true
  end

  create_table "permissions_roles", id: false, force: :cascade do |t|
    t.bigint "permission_id", null: false
    t.bigint "role_id", null: false
    t.index ["permission_id", "role_id"], name: "index_permissions_roles_on_permission_id_and_role_id", unique: true
    t.index ["permission_id"], name: "index_permissions_roles_on_permission_id"
    t.index ["role_id"], name: "index_permissions_roles_on_role_id"
  end

  create_table "permissions_tiers", id: false, force: :cascade do |t|
    t.bigint "permission_id", null: false
    t.bigint "tier_id", null: false
    t.index ["permission_id"], name: "index_permissions_tiers_on_permission_id"
    t.index ["tier_id", "permission_id"], name: "index_permissions_tiers_on_tier_id_and_permission_id", unique: true
    t.index ["tier_id"], name: "index_permissions_tiers_on_tier_id"
  end

  create_table "playlists", force: :cascade do |t|
    t.string "name", null: false
    t.string "deezer_id"
    t.string "deezer_url"
    t.string "image_url"
    t.text "description"
    t.integer "tracks_count", default: 0, null: false
    t.integer "imported_tracks_count", default: 0, null: false
    t.string "import_status", default: "pending", null: false
    t.text "import_error"
    t.bigint "user_id", null: false
    t.bigint "genre_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "qr_status", default: "pending", null: false
    t.integer "qr_generated_count", default: 0, null: false
    t.text "qr_error"
    t.string "deck_type", default: "static", comment: "Deck type (e.g. static, dynamic)"
    t.string "spotify_url"
    t.boolean "stems_enabled", default: false, null: false, comment: "Split songs into stems after a Spotify import"
    t.string "song_server_run", comment: "Id of the current background run; a run that finds another id here stops"
    t.datetime "song_server_seen_at", comment: "Last time the run did something, to notice one lost in a restart"
    t.string "song_server_error"
    t.string "song_server_import", comment: "Import job id on the song server"
    t.integer "import_total", comment: "Songs in the Spotify playlist"
    t.integer "import_cursor", default: 0, null: false, comment: "Songs of the import job handled so far"
    t.boolean "full_song_import", default: false, null: false
    t.json "import_manifest"
    t.boolean "shared", default: true, null: false, comment: "Everybody can play it, not only the owner and those it was shared with"
    t.string "card_front", default: "info", null: false, comment: "Front of the printed cards: info, or marker for only an ArUco marker"
    t.index ["deezer_id"], name: "index_playlists_on_deezer_id"
    t.index ["genre_id"], name: "index_playlists_on_genre_id"
    t.index ["import_status"], name: "index_playlists_on_import_status"
    t.index ["qr_status"], name: "index_playlists_on_qr_status"
    t.index ["user_id"], name: "index_playlists_on_user_id"
  end

  create_table "roles", force: :cascade do |t|
    t.string "name", null: false
    t.text "description"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.boolean "is_default", default: false, null: false, comment: "What people without a role of their own may do"
    t.boolean "for_groups", default: false, null: false, comment: "Can be given to a member of a group, for that group"
    t.index ["is_default"], name: "index_roles_on_is_default", unique: true, where: "is_default"
    t.index ["name"], name: "index_roles_on_name", unique: true
  end

  create_table "room_participants", force: :cascade do |t|
    t.bigint "room_id", null: false
    t.string "session_id", null: false
    t.string "name"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "participant_id"
    t.index ["participant_id"], name: "index_room_participants_on_participant_id"
    t.index ["room_id", "session_id"], name: "index_room_participants_on_room_id_and_session_id", unique: true
    t.index ["room_id"], name: "index_room_participants_on_room_id"
  end

  create_table "rooms", force: :cascade do |t|
    t.string "code", null: false
    t.bigint "host_id"
    t.bigint "current_track_id"
    t.boolean "revealed", default: false, null: false
    t.string "status", default: "active", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.jsonb "state_json", default: {}, null: false
    t.bigint "playlist_id"
    t.boolean "tv_mode", default: false, null: false, comment: "A TV screen runs this game; phones are controllers"
    t.integer "listen_seconds", default: 30, null: false, comment: "0 plays the whole song"
    t.index ["code"], name: "index_rooms_on_code", unique: true
    t.index ["current_track_id"], name: "index_rooms_on_current_track_id"
    t.index ["host_id"], name: "index_rooms_on_host_id"
    t.index ["playlist_id"], name: "index_rooms_on_playlist_id"
  end

  create_table "settings", force: :cascade do |t|
    t.string "key", null: false
    t.text "value"
    t.string "value_type", default: "string", null: false
    t.string "group", default: "general"
    t.text "description"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["group"], name: "index_settings_on_group"
    t.index ["key"], name: "index_settings_on_key", unique: true
  end

  create_table "solid_queue_blocked_executions", force: :cascade do |t|
    t.bigint "job_id", null: false
    t.string "queue_name", null: false
    t.integer "priority", default: 0, null: false
    t.string "concurrency_key", null: false
    t.datetime "expires_at", null: false
    t.datetime "created_at", null: false
    t.index ["concurrency_key", "priority", "job_id"], name: "index_solid_queue_blocked_executions_for_release"
    t.index ["expires_at", "concurrency_key"], name: "index_solid_queue_blocked_executions_for_maintenance"
    t.index ["job_id"], name: "index_solid_queue_blocked_executions_on_job_id", unique: true
  end

  create_table "solid_queue_claimed_executions", force: :cascade do |t|
    t.bigint "job_id", null: false
    t.bigint "process_id"
    t.datetime "created_at", null: false
    t.index ["job_id"], name: "index_solid_queue_claimed_executions_on_job_id", unique: true
    t.index ["process_id", "job_id"], name: "index_solid_queue_claimed_executions_on_process_id_and_job_id"
  end

  create_table "solid_queue_failed_executions", force: :cascade do |t|
    t.bigint "job_id", null: false
    t.text "error"
    t.datetime "created_at", null: false
    t.index ["job_id"], name: "index_solid_queue_failed_executions_on_job_id", unique: true
  end

  create_table "solid_queue_jobs", force: :cascade do |t|
    t.string "queue_name", null: false
    t.string "class_name", null: false
    t.text "arguments"
    t.integer "priority", default: 0, null: false
    t.string "active_job_id"
    t.datetime "scheduled_at"
    t.datetime "finished_at"
    t.string "concurrency_key"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["active_job_id"], name: "index_solid_queue_jobs_on_active_job_id"
    t.index ["class_name"], name: "index_solid_queue_jobs_on_class_name"
    t.index ["finished_at"], name: "index_solid_queue_jobs_on_finished_at"
    t.index ["queue_name", "finished_at"], name: "index_solid_queue_jobs_for_filtering"
    t.index ["scheduled_at", "finished_at"], name: "index_solid_queue_jobs_for_alerting"
  end

  create_table "solid_queue_pauses", force: :cascade do |t|
    t.string "queue_name", null: false
    t.datetime "created_at", null: false
    t.index ["queue_name"], name: "index_solid_queue_pauses_on_queue_name", unique: true
  end

  create_table "solid_queue_processes", force: :cascade do |t|
    t.string "kind", null: false
    t.datetime "last_heartbeat_at", null: false
    t.bigint "supervisor_id"
    t.integer "pid", null: false
    t.string "hostname"
    t.text "metadata"
    t.datetime "created_at", null: false
    t.string "name", null: false
    t.index ["last_heartbeat_at"], name: "index_solid_queue_processes_on_last_heartbeat_at"
    t.index ["name", "supervisor_id"], name: "index_solid_queue_processes_on_name_and_supervisor_id", unique: true
    t.index ["supervisor_id"], name: "index_solid_queue_processes_on_supervisor_id"
  end

  create_table "solid_queue_ready_executions", force: :cascade do |t|
    t.bigint "job_id", null: false
    t.string "queue_name", null: false
    t.integer "priority", default: 0, null: false
    t.datetime "created_at", null: false
    t.index ["job_id"], name: "index_solid_queue_ready_executions_on_job_id", unique: true
    t.index ["priority", "job_id"], name: "index_solid_queue_poll_all"
    t.index ["queue_name", "priority", "job_id"], name: "index_solid_queue_poll_by_queue"
  end

  create_table "solid_queue_recurring_executions", force: :cascade do |t|
    t.bigint "job_id", null: false
    t.string "task_key", null: false
    t.datetime "run_at", null: false
    t.datetime "created_at", null: false
    t.index ["job_id"], name: "index_solid_queue_recurring_executions_on_job_id", unique: true
    t.index ["task_key", "run_at"], name: "index_solid_queue_recurring_executions_on_task_key_and_run_at", unique: true
  end

  create_table "solid_queue_recurring_tasks", force: :cascade do |t|
    t.string "key", null: false
    t.string "schedule", null: false
    t.string "command", limit: 2048
    t.string "class_name"
    t.text "arguments"
    t.string "queue_name"
    t.integer "priority", default: 0
    t.boolean "static", default: true, null: false
    t.text "description"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["key"], name: "index_solid_queue_recurring_tasks_on_key", unique: true
    t.index ["static"], name: "index_solid_queue_recurring_tasks_on_static"
  end

  create_table "solid_queue_scheduled_executions", force: :cascade do |t|
    t.bigint "job_id", null: false
    t.string "queue_name", null: false
    t.integer "priority", default: 0, null: false
    t.datetime "scheduled_at", null: false
    t.datetime "created_at", null: false
    t.index ["job_id"], name: "index_solid_queue_scheduled_executions_on_job_id", unique: true
    t.index ["scheduled_at", "priority", "job_id"], name: "index_solid_queue_dispatch_all"
  end

  create_table "solid_queue_semaphores", force: :cascade do |t|
    t.string "key", null: false
    t.integer "value", default: 1, null: false
    t.datetime "expires_at", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["expires_at"], name: "index_solid_queue_semaphores_on_expires_at"
    t.index ["key", "value"], name: "index_solid_queue_semaphores_on_key_and_value"
    t.index ["key"], name: "index_solid_queue_semaphores_on_key", unique: true
  end

  create_table "song_demos", force: :cascade do |t|
    t.bigint "track_id"
    t.boolean "enabled", default: false, null: false
    t.string "note", default: "", null: false, comment: "A few words from the owner, shown above the song"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["track_id"], name: "index_song_demos_on_track_id"
  end

  create_table "tiers", force: :cascade do |t|
    t.string "name", null: false
    t.text "description"
    t.boolean "is_default", default: false, null: false, comment: "For people without a subscription, or after it ended"
    t.jsonb "limits", default: {}, null: false, comment: "How much of something is included; a missing one has no limit"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["is_default"], name: "index_tiers_on_is_default", unique: true, where: "is_default"
    t.index ["name"], name: "index_tiers_on_name", unique: true
  end

  create_table "track_stems", force: :cascade do |t|
    t.bigint "track_id", null: false
    t.string "name", null: false
    t.string "separator_model"
    t.integer "sample_rate"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["track_id", "name"], name: "index_track_stems_on_track_id_and_name", unique: true
  end

  create_table "tracks", force: :cascade do |t|
    t.bigint "playlist_id", null: false
    t.string "deezer_id"
    t.string "title", null: false
    t.string "artist_name", null: false
    t.string "album_name"
    t.string "album_cover_url"
    t.string "preview_url"
    t.integer "duration_seconds"
    t.integer "release_year"
    t.string "token", null: false
    t.boolean "qr_generated", default: false, null: false
    t.integer "position", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "isrc", comment: "ISRC information for the track"
    t.string "deezer_album_id"
    t.datetime "preview_url_expires_at"
    t.string "qr_code_digest"
    t.string "spotify_uri"
    t.string "external_web_url"
    t.string "stems_status", default: "none", null: false, comment: "none, waiting, splitting, ready or failed"
    t.string "stems_job", comment: "Separation job id on the song server"
    t.string "stems_error"
    t.text "stems_warnings"
    t.integer "clip_start_seconds"
    t.index ["deezer_id"], name: "index_tracks_on_deezer_id"
    t.index ["playlist_id", "position"], name: "index_tracks_on_playlist_id_and_position"
    t.index ["playlist_id"], name: "index_tracks_on_playlist_id"
    t.index ["token"], name: "index_tracks_on_token", unique: true
  end

  create_table "users", force: :cascade do |t|
    t.string "email"
    t.string "encrypted_password"
    t.datetime "remember_created_at"
    t.boolean "admin", default: false, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "role_id"
    t.string "provider"
    t.string "uid"
    t.text "spotify_access_token"
    t.text "spotify_refresh_token"
    t.datetime "spotify_token_expires_at"
    t.string "name"
    t.string "image_url"
    t.string "spotify_product"
    t.string "spotify_country"
    t.string "confirmation_token"
    t.datetime "confirmed_at"
    t.datetime "confirmation_sent_at"
    t.string "unconfirmed_email", comment: "New address that waits for its own verification"
    t.string "reset_password_token"
    t.datetime "reset_password_sent_at"
    t.integer "failed_attempts", default: 0, null: false
    t.datetime "locked_at"
    t.bigint "tier_id"
    t.datetime "tier_ends_at", comment: "Empty: no end. After it the default tier counts"
    t.datetime "suspended_at"
    t.string "invitation_key", comment: "The invitation they signed up with, used once their address is verified"
    t.string "gender", comment: "woman, man, nonbinary or undisclosed. Empty: never asked"
    t.integer "birth_year"
    t.string "country", comment: "Two-letter ISO code"
    t.index ["confirmation_token"], name: "index_users_on_confirmation_token", unique: true
    t.index ["email"], name: "index_users_on_email", unique: true
    t.index ["provider", "uid"], name: "index_users_on_provider_and_uid", unique: true
    t.index ["reset_password_token"], name: "index_users_on_reset_password_token", unique: true
    t.index ["role_id"], name: "index_users_on_role_id"
    t.index ["tier_id"], name: "index_users_on_tier_id"
  end

  add_foreign_key "access_events", "groups", on_delete: :nullify
  add_foreign_key "access_events", "users", column: "actor_id", on_delete: :nullify
  add_foreign_key "access_events", "users", on_delete: :nullify
  add_foreign_key "access_rules", "permissions"
  add_foreign_key "active_storage_attachments", "active_storage_blobs", column: "blob_id"
  add_foreign_key "active_storage_variant_records", "active_storage_blobs", column: "blob_id"
  add_foreign_key "aruco_deck_slots", "aruco_decks"
  add_foreign_key "aruco_deck_slots", "tracks"
  add_foreign_key "aruco_decks", "playlists"
  add_foreign_key "classification_values", "classifications"
  add_foreign_key "games", "playlists"
  add_foreign_key "games", "users"
  add_foreign_key "group_invitation_uses", "group_invitations"
  add_foreign_key "group_invitation_uses", "users", on_delete: :cascade
  add_foreign_key "group_invitations", "groups"
  add_foreign_key "group_invitations", "roles"
  add_foreign_key "group_invitations", "users", column: "created_by_id", on_delete: :nullify
  add_foreign_key "group_memberships", "group_invitations", on_delete: :nullify
  add_foreign_key "group_memberships", "groups"
  add_foreign_key "group_memberships", "roles"
  add_foreign_key "group_memberships", "users", on_delete: :cascade
  add_foreign_key "groups", "roles", column: "joining_role_id"
  add_foreign_key "newsletter_campaign_groups", "groups", on_delete: :cascade
  add_foreign_key "newsletter_campaign_groups", "newsletter_campaigns", column: "campaign_id", on_delete: :cascade
  add_foreign_key "newsletter_campaigns", "newsletter_campaigns", column: "first_campaign_id", on_delete: :nullify
  add_foreign_key "newsletter_deliveries", "newsletter_campaigns", column: "campaign_id", on_delete: :cascade
  add_foreign_key "newsletter_deliveries", "newsletter_subscribers", column: "subscriber_id", on_delete: :nullify
  add_foreign_key "permissions_roles", "permissions"
  add_foreign_key "permissions_roles", "roles"
  add_foreign_key "permissions_tiers", "permissions"
  add_foreign_key "permissions_tiers", "tiers"
  add_foreign_key "playlists", "classification_values", column: "genre_id"
  add_foreign_key "playlists", "users"
  add_foreign_key "room_participants", "rooms"
  add_foreign_key "room_participants", "users", column: "participant_id"
  add_foreign_key "rooms", "playlists"
  add_foreign_key "rooms", "tracks", column: "current_track_id"
  add_foreign_key "rooms", "users", column: "host_id"
  add_foreign_key "solid_queue_blocked_executions", "solid_queue_jobs", column: "job_id", on_delete: :cascade
  add_foreign_key "solid_queue_claimed_executions", "solid_queue_jobs", column: "job_id", on_delete: :cascade
  add_foreign_key "solid_queue_failed_executions", "solid_queue_jobs", column: "job_id", on_delete: :cascade
  add_foreign_key "solid_queue_ready_executions", "solid_queue_jobs", column: "job_id", on_delete: :cascade
  add_foreign_key "solid_queue_recurring_executions", "solid_queue_jobs", column: "job_id", on_delete: :cascade
  add_foreign_key "solid_queue_scheduled_executions", "solid_queue_jobs", column: "job_id", on_delete: :cascade
  add_foreign_key "song_demos", "tracks", on_delete: :nullify
  add_foreign_key "track_stems", "tracks"
  add_foreign_key "tracks", "playlists"
  add_foreign_key "users", "roles"
  add_foreign_key "users", "tiers"
end
