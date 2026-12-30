# frozen_string_literal: true

module Admin
  class ClassificationItemPolicy < ApplicationPolicy
    def index?
      admin?
    end
  end
end
