# frozen_string_literal: true

module Api
  module AccessPresenter
    PER_PAGE = 100

    class << self
      def groups(query:, archived:)
        found = (archived ? Group.archived : Group.active).ordered
        found = found.name_matches(query) if query.present?
        found = found.includes(:group_memberships, :joining_role, :group_invitations, access_rules: :permission, content_shares: :item).to_a
        found.map do |group|
          {
            id: group.id, name: group.name, description: group.description, joining: group.joining, archived: group.archived?,
            members: group.group_memberships.size, working_links: group.group_invitations.count(&:usable?),
            shares: group.content_shares.select(&:item).map { |share| share_json(share) },
            rules: group.access_rules.to_h { |rule| [rule.permission.code, rule.effect] }, role_of_new_members: group.joining_role&.name
          }
        end
      end

      def users(query:, group:, page:)
        page = [page, 1].max
        found = User.all
        found = found.merge(User.email_matches(query).or(User.name_matches(query))) if query.present?
        found = found.where(id: GroupMembership.where(group: named(group)).select(:user_id)) if group.present?
        people = found.includes(:role, :tier, :groups).order(:id).offset((page - 1) * PER_PAGE).limit(PER_PAGE).to_a
        { total: found.count, page: page, more: found.count > page * PER_PAGE, users: people.map { |user| person(user) } }
      end

      def user(user)
        presenter = Admin::Users::ShowPresenter.new(user: user)
        person(user).merge(
          groups: presenter.memberships.map { |membership| { id: membership.group_id, name: membership.group.name, role: membership.role&.name, since: membership.created_at.to_date } },
          tier_ends_on: user.tier_ends_at&.to_date,
          permissions: presenter.decisions.values.flatten(1).map { |permission, decision| { code: permission.code, name: permission.name, allowed: decision.allowed?, why: presenter.reason(decision) } },
          limits: presenter.limits.map { |name, limit, used| { name: name, limit: limit, used: used } },
          content: presenter.content.map { |item, rights, sources| { type: item.model_name.human, id: item.id, name: item.name, may: rights, from: sources } }
        )
      end

      private

      def named(group)
        group.match?(/\A\d{1,18}\z/) ? Group.where(id: group) : Group.where("LOWER(name) = ?", group.downcase)
      end

      def share_json(share)
        { type: share.item.model_name.human, id: share.item_id, name: share.item.name, may: ContentShare::RIGHTS.select { |right| share.allows?(right) } }
      end

      def person(user)
        {
          id: user.id, name: user.display_name, email: user.email, admin: user.admin?, suspended: user.suspended?, joined: user.created_at.to_date,
          role: (user.role || Role.default)&.name, tier: (user.current_tier || Tier.default)&.name, groups: user.groups.reject(&:archived?).map(&:name).sort
        }
      end
    end
  end
end
