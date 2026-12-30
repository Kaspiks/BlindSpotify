# frozen_string_literal: true

module Admin
  class AccessEventsController < BaseController
    def index
      @presenter = Admin::AccessEvents::IndexPresenter.new(query: params[:q], group_id: params[:group_id], page: params[:page])
    end
  end
end
