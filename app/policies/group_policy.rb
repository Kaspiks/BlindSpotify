# frozen_string_literal: true

# For the group pages of the game. The admin panel does not use it: admins can do everything there.
class GroupPolicy < ApplicationPolicy
  def index?
    user.present?
  end

  def show?
    !record.archived? && (record.member?(user) || join?)
  end

  def join?
    record.open? && !record.archived? && can?("groups.join")
  end

  def invite?
    record.member?(user) && !record.closed? && can?("users.invite", group: record)
  end
end
