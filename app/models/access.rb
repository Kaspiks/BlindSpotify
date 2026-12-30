# frozen_string_literal: true

# Decides what somebody may do. Everything that has to know asks here, so there is one answer everywhere.
#
#   Access.for(user).can?("playlists.play")
#   Access.for(user).can?("users.invite", group: group)
#   Access.for(user).playlists(:play)              # a relation
#   Access.for(user).decision("tv_mode.access")    # the answer with its reasons
#
# In this order:
# 1. A suspended account may do nothing. An admin account may do everything.
# 2. Blocked for the person or by any of their groups: refused, whatever else allows it.
# 3. Somebody has to allow it: their role (or the default role), one of their groups, a role inside a group, or the person.
# 4. Their subscription tier has to include it. A group or person set to "even outside the tier" skips this step.
#
# Being in a group never makes anybody an admin: only users.admin does, and no group, role or invitation can set it.
class Access
  Decision = Data.define(:code, :allowed, :reason, :sources) do
    alias_method :allowed?, :allowed
  end
  # kind: role, default_role, group_role, group or person. effect: allow, override or deny.
  Source = Data.define(:kind, :name, :effect)

  # What each way of using something shared asks for.
  RIGHTS = {
    "Playlist" => { view: "playlists.view", play: "playlists.play", print: "cards.download" },
    "ArucoDeck" => { view: "decks.view", play: "aruco.access", print: "cards.download" }
  }.freeze

  class << self
    # Kept until the end of the request, so a change counts from the next click on.
    def for(user)
      Current.access ||= {}
      Current.access[user&.id || :visitor] ||= new(user)
    end

    def forget
      Current.access = nil
    end
  end

  attr_reader :user

  def initialize(user)
    @user = user
    @decisions = {}
  end

  def can?(code, group: nil)
    decision(code, group: group).allowed?
  end

  def decision(code, group: nil)
    @decisions[[code.to_s, group&.id]] ||= decide(code.to_s, group)
  end

  def role
    @role ||= user&.role || Role.default
  end

  def tier
    @tier ||= user&.current_tier || Tier.default
  end

  # Groups that count: archived ones give nothing.
  def memberships
    @memberships ||= user ? user.group_memberships.joins(:group).merge(Group.active).includes(role: :permissions, group: { access_rules: :permission }).to_a : []
  end

  def groups = memberships.map(&:group)

  # nil: no limit.
  def limit(key)
    return if user&.admin?

    tier&.limits&.fetch(key.to_s, nil)
  end

  def used(key)
    case key.to_s
    when "own_playlists" then user.playlists.count
    when "rooms_per_day" then user.rooms.where(created_at: 1.day.ago..).count
    when "games_per_day" then user.games.where(created_at: 1.day.ago..).count
    end
  end

  def limit_reached?(key)
    most = limit(key)
    most.present? && used(key) >= most
  end

  # Playlists somebody owns, was given, or that are open to everybody. `everybody: false` leaves the last out.
  def playlists(right = :view, everybody: right == :play)
    return Playlist.none unless can?(RIGHTS["Playlist"].fetch(right))

    found = Playlist.where(id: shared_ids("Playlist", right))
    found = found.or(Playlist.where(user_id: user.id)) if user
    found = found.or(Playlist.where(shared: true)) if everybody
    found
  end

  def decks(right = :view, everybody: right == :play)
    return ArucoDeck.none unless can?(RIGHTS["ArucoDeck"].fetch(right))

    found = ArucoDeck.where(id: shared_ids("ArucoDeck", right))
    everybody ? found.or(ArucoDeck.where(shared: true)) : found
  end

  def playlist?(playlist, right = :view)
    playlist.present? && playlists(right).exists?(playlist.id)
  end

  def deck?(deck, right = :view)
    deck.present? && decks(right).exists?(deck.id)
  end

  # What was shared with the person and with their groups.
  def shares
    @shares ||= find_shares
  end

  private

  def shared_ids(type, right)
    shares.select { |share| share.item_type == type && share.allows?(right) }.map(&:item_id).uniq
  end

  def find_shares
    return [] unless user

    found = ContentShare.where(grantee_type: "User", grantee_id: user.id)
    found = found.or(ContentShare.where(grantee_type: "Group", grantee_id: memberships.map(&:group_id))) if can?("groups.content")
    found.order(:position, :id).to_a
  end

  def decide(code, group)
    permission = Registry.permission(code)
    answer = ->(allowed, reason, sources = []) { Decision.new(code: code, allowed: allowed, reason: reason, sources: sources) }

    return answer.(false, :unknown) unless permission
    return answer.(false, :signed_out) unless user || permission.visitor?
    return answer.(false, :suspended) if user&.suspended?
    return answer.(false, :unavailable) unless permission.available?
    return answer.(true, :admin) if user&.admin?
    return answer.(false, :not_member) if permission.in_group? && counting(group).empty?

    sources = sources_of(permission, group)
    blocks = sources.select { |source| source.effect == "deny" }
    return answer.(false, :blocked, blocks) if blocks.any?
    return answer.(false, :not_given) if sources.empty?
    return answer.(true, :given, sources) if !permission.tiered? || tier&.includes?(code)

    past_tier = sources.select { |source| source.effect == "override" }
    past_tier.any? ? answer.(true, :outside_tier, past_tier) : answer.(false, :not_in_tier, sources)
  end

  def counting(group)
    group ? memberships.select { |membership| membership.group_id == group.id } : memberships
  end

  def sources_of(permission, group)
    # What a group says about itself stays inside that group. Everything else counts everywhere.
    counted = permission.in_group? ? counting(group) : memberships
    [role_source(permission), *person_sources(permission), *counted.flat_map { |membership| group_sources(membership, permission) }].compact
  end

  def role_source(permission)
    return unless role&.includes?(permission.code)

    Source.new(kind: user&.role ? :role : :default_role, name: role.name, effect: "allow")
  end

  def person_sources(permission)
    @person_rules ||= user ? user.access_rules.includes(:permission).to_a : []
    @person_rules.select { |rule| rule.permission.code == permission.code }.map { |rule| Source.new(kind: :person, name: nil, effect: rule.effect) }
  end

  def group_sources(membership, permission)
    group = membership.group
    found = group.access_rules.select { |rule| rule.permission.code == permission.code }
                 .map { |rule| Source.new(kind: :group, name: group.name, effect: rule.effect) }
    if membership.role&.for_groups? && membership.role.includes?(permission.code)
      found << Source.new(kind: :group_role, name: "#{membership.role.name}, #{group.name}", effect: "allow")
    end
    found
  end
end
