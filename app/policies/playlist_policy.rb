# frozen_string_literal: true

# Owners look after their playlists. Who else may open, play or print one is up to Access: see app/models/access.rb.
class PlaylistPolicy < ApplicationPolicy
  def index?
    can?("playlists.view") || can?("decks.view")
  end

  def show?
    access.playlist?(record, :view)
  end

  def play?
    access.playlist?(record, :play)
  end

  def cards?
    access.playlist?(record, :print)
  end

  def new?
    create?
  end

  def create?
    import_from_deezer? || import_from_spotify?
  end

  def destroy?
    owner? && can?("playlists.delete")
  end

  def edit_years?
    owner? && record.completed?
  end

  def import?
    return owner? && import_from_spotify? && !record.completed? if record.full_song_import?
    return owner? && import_from_spotify? if record.spotify?

    owner? && record.deezer_id.present? && import_from_deezer?
  end

  def import_from_deezer?
    can?("playlists.import_deezer")
  end

  # Imports and stems run on the host's own song server and paid GPU time, so only those who were given it can use them.
  def use_song_server?
    can?("playlists.import_spotify")
  end

  alias import_from_spotify? use_song_server?

  def download_stem?
    owner? && can?("playlists.download_stems")
  end

  def split_stems?
    owner? && record.song_server? && record.completed? && use_song_server?
  end

  class Scope < ApplicationPolicy::Scope
    def resolve
      Access.for(user).playlists(:view)
    end
  end

  private

  def access
    Access.for(user)
  end

  def owner?
    user.present? && record.user_id == user.id
  end
end
