# frozen_string_literal: true

class Role < ApplicationRecord
  include ChangesAccess
  include DefaultChoice

  has_many :users, dependent: :restrict_with_error
  has_many :group_memberships, dependent: :restrict_with_error
  has_many :default_for_groups, class_name: "Group", foreign_key: :joining_role_id, inverse_of: :joining_role, dependent: :nullify
  has_many :group_invitations, dependent: :nullify
  has_and_belongs_to_many :permissions

  validates :name, presence: true, uniqueness: true
  validate { errors.add(:for_groups, :in_use) if persisted? && for_groups_changed?(to: false) && used_in_groups? }

  scope :for_groups, -> { where(for_groups: true) }
  scope :ordered, -> { order(is_default: :desc, name: :asc) }

  searchable_text_column :name

  sortable_by(
    columns: [:name, :created_at],
    defaults: { column: :name, direction: :asc }
  )

  def includes?(code)
    permissions.any? { |permission| permission.code == code }
  end
  alias has_permission? includes?

  def to_s
    name
  end

  private

  def used_in_groups?
    group_memberships.exists? || default_for_groups.exists? || group_invitations.exists?
  end
end

# == Schema Information
#
# Table name: roles
#
#  id                                                              :bigint           not null, primary key
#  description                                                     :text
#  for_groups(Can be given to a member of a group, for that group) :boolean          default(FALSE), not null
#  is_default(What people without a role of their own may do)      :boolean          default(FALSE), not null
#  name                                                            :string           not null
#  created_at                                                      :datetime         not null
#  updated_at                                                      :datetime         not null
#
# Indexes
#
#  index_roles_on_is_default  (is_default) UNIQUE WHERE is_default
#  index_roles_on_name        (name) UNIQUE
#
