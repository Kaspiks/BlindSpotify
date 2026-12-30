# frozen_string_literal: true

# The history of memberships and permissions. Lines are only ever added.
class AccessEvent < ApplicationRecord
  belongs_to :actor, class_name: "User", optional: true
  belongs_to :user, optional: true
  belongs_to :group, optional: true

  validates :action, presence: true

  scope :newest_first, -> { order(created_at: :desc, id: :desc) }

  # by: who did it, or nil for the app itself. Never put links or keys into the details.
  def self.record(action, by: nil, user: nil, group: nil, **details)
    names = { by: by&.display_name, user: user&.display_name, group: group&.name }.compact
    create!(action: action, actor: by, user: user, group: group&.persisted? ? group : nil, details: names.merge(details.compact))
  end

  def readonly?
    persisted?
  end
end

# == Schema Information
#
# Table name: access_events
#
#  id                                                                                 :bigint           not null, primary key
#  action                                                                             :string           not null
#  details(Names as they were, so the history can be read after something is deleted) :jsonb            not null
#  created_at                                                                         :datetime         not null
#  actor_id                                                                           :bigint
#  group_id                                                                           :bigint
#  user_id(Who it happened to)                                                        :bigint
#
# Indexes
#
#  index_access_events_on_actor_id    (actor_id)
#  index_access_events_on_created_at  (created_at)
#  index_access_events_on_group_id    (group_id)
#  index_access_events_on_user_id     (user_id)
#
# Foreign Keys
#
#  fk_rails_...  (actor_id => users.id) ON DELETE => nullify
#  fk_rails_...  (group_id => groups.id) ON DELETE => nullify
#  fk_rails_...  (user_id => users.id) ON DELETE => nullify
#
