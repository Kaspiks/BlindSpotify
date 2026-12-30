# frozen_string_literal: true

class ApplicationPolicy
  attr_reader :user, :record

  def initialize(user, record)
    @user = user
    @record = record
  end

  def index? = false
  def show? = false
  def create? = false
  def new? = create?
  def update? = false
  def edit? = update?
  def destroy? = false

  def admin?
    user&.admin?
  end

  class Scope
    def initialize(user, scope)
      @user = user
      @scope = scope
    end

    def resolve
      raise NoMethodError, "You must define #resolve in #{self.class}"
    end

    private

    attr_reader :user, :scope
  end

  private

  # Usage: can?("playlists.play") or can?("users.invite", group: group). The names are in config/access.yml.
  def can?(permission, group: nil)
    Access.for(user).can?(permission, group: group)
  end

  # Check if user can access admin area
  def admin_access?
    admin?
  end
end
