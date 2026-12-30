# frozen_string_literal: true

# Groups as their members see them. Nobody learns here who else is in one, also not somebody who may invite people: the
# list of members is only in the admin panel.
class GroupsController < ApplicationController
  before_action :set_group, except: :index

  def index
    @groups = current_user.groups.active.with_attached_image.ordered
    @open_groups = Access.for(current_user).can?("groups.join") ? Group.open_to_all.where.not(id: @groups).with_attached_image.ordered : Group.none
  end

  def show
    authorize @group
    @member = @group.member?(current_user)
    return unless @member

    @playlists = shared_items("Playlist")
    @decks = shared_items("ArucoDeck")
    @invitations = @group.group_invitations.newest_first.where(created_by: current_user).select(&:usable?) if policy(@group).invite?
  end

  def join
    authorize @group
    Groups::Members.add(@group, current_user, by: current_user, how: "joined")
    redirect_to group_path(@group), notice: t("invitations.results.joined", group: @group.name), status: :see_other
  end

  def leave
    membership = @group.group_memberships.find_by!(user: current_user)
    Groups::Members.remove(membership, by: current_user)
    redirect_to groups_path, notice: t_context(".success", group: @group.name), status: :see_other
  end

  private

  def set_group
    @group = Group.active.find(params[:id])
  end

  # In the order an admin gave them. Only what this person can use: their role or tier may leave something out.
  def shared_items(type)
    access = Access.for(current_user)
    shares = @group.content_shares.where(item_type: type).includes(:item).select(&:item)
    usable = access.shares & shares
    usable.select { |share| ContentShare::RIGHTS.any? { |right| share.allows?(right) && access.can?(Access::RIGHTS[type][right.to_sym]) } }.map(&:item)
  end
end
