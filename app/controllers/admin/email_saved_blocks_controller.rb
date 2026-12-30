# frozen_string_literal: true

module Admin
  # Blocks kept for later.
  class EmailSavedBlocksController < BaseController
    def create
      raw = params[:block]
      block = NewsletterSavedBlock.new(name: params[:name], block: raw.respond_to?(:to_unsafe_h) ? raw.to_unsafe_h : nil)
      if block.save
        render json: block.as_json(only: %i[id name block]), status: :created
      else
        render json: { error: block.errors.full_messages.to_sentence }, status: :unprocessable_entity
      end
    end

    def destroy
      NewsletterSavedBlock.find(params[:id]).destroy!
      head :no_content
    end
  end
end
