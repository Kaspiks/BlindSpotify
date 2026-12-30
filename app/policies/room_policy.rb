# frozen_string_literal: true

class RoomPolicy < ApplicationPolicy
  # The host gets in either way. Everybody else plays online, which the host must be allowed to offer.
  def show?
    record.present? && record.active? && (record.host?(user) || record.open_to_players?)
  end

  def new?
    create?
  end

  def create?
    online? || offline?
  end

  def online?
    can?("online_mode.access")
  end

  def offline?
    can?("offline_mode.access")
  end

  def use_tv?
    online? && can?("tv_mode.access")
  end

  def tv?
    hosting? && use_tv?
  end

  def play_track?
    hosting?
  end

  def reveal?
    hosting?
  end

  def next?
    hosting?
  end

  class Scope < ApplicationPolicy::Scope
    def resolve
      return scope.none unless user

      scope.where(host_id: user.id)
    end
  end

  private

  def hosting?
    record.present? && record.host?(user) && record.active?
  end
end
