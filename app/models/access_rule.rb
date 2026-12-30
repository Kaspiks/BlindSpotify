# frozen_string_literal: true

class AccessRule < ApplicationRecord
  include ChangesAccess

  EFFECTS = %w[allow override deny].freeze

  belongs_to :subject, polymorphic: true
  belongs_to :permission

  validates :effect, inclusion: { in: EFFECTS }
  validates :permission_id, uniqueness: { scope: %i[subject_type subject_id] }
end

# == Schema Information
#
# Table name: access_rules
#
#  id                                                                    :bigint           not null, primary key
#  effect(allow, override (also outside the tier) or deny (always wins)) :string           not null
#  subject_type                                                          :string           not null
#  created_at                                                            :datetime         not null
#  updated_at                                                            :datetime         not null
#  permission_id                                                         :bigint           not null
#  subject_id(Group or User)                                             :bigint           not null
#
# Indexes
#
#  idx_on_subject_type_subject_id_permission_id_c32a5fb9ff  (subject_type,subject_id,permission_id) UNIQUE
#  index_access_rules_on_permission_id                      (permission_id)
#
# Foreign Keys
#
#  fk_rails_...  (permission_id => permissions.id)
#
