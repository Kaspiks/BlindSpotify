# frozen_string_literal: true

module Admin
  # Turns what is in the editor into the real email, without saving it.
  class EmailPreviewsController < BaseController
    include EditsNewsletterContent

    def create
      render_email(NewsletterTemplate.new(content_params.except(:lock_version)), editing: params[:editing] == "1")
    end

    # A ready-made one, for the page to start from.
    def show
      render_email(NewsletterTemplate.new(::Newsletters::StarterBlocks::ALL.fetch(params[:id]).slice(:subject, :preheader, :blocks).deep_dup))
    rescue KeyError
      head :not_found
    end
  end
end
