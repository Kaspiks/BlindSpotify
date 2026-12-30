# frozen_string_literal: true

# Everybody's own profile. There is no page for the profile of somebody else.
class ProfilesController < ApplicationController
  before_action :set_profile

  def show; end

  def update
    @profile.assign_attributes(profile_params)
    return render :show, status: :unprocessable_entity unless @profile.save(context: :profile)

    redirect_to profile_path, notice: t_context(".success"), status: :see_other
  end

  private

  # Not current_user itself: the menu would show a nickname that was not saved.
  def set_profile
    @profile = User.find(current_user.id)
  end

  def profile_params
    params.require(:user).permit(:name, :gender, :birth_year, :country)
  end
end
