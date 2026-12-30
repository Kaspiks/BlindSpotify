# frozen_string_literal: true

class GamePolicy < ApplicationPolicy
  def index?
    user.present?
  end

  def show?
    owner?
  end

  def new?
    create?
  end

  def create?
    can?("games.play")
  end

  def next_track?
    playable? && record.active?
  end

  def reveal?
    playable? && record.active?
  end

  def abandon?
    owner? && record.active?
  end

  # A game stops when its playlist is taken away from the player.
  def playable?
    owner? && create? && Access.for(user).playlist?(record.playlist, :play)
  end

  class Scope < ApplicationPolicy::Scope
    def resolve
      scope.where(user: user)
    end
  end

  private

  def owner?
    user.present? && record.user_id == user.id
  end
end
