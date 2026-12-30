# frozen_string_literal: true

module Admin
  # Saved newsletters to start new ones from.
  class EmailTemplatesController < BaseController
    include EditsNewsletterContent

    before_action :set_template, only: %i[edit update destroy duplicate preview]

    def index
      @presenter = Admin::EmailTemplates::IndexPresenter.new(templates: NewsletterTemplate.recent)
    end

    # Pages to start from: empty, or one of ours.
    def new
    end

    def create
      template = NewsletterTemplate.create!(name: t_context(".new_name"), **starting_content)
      redirect_to edit_admin_email_template_path(template)
    end

    def edit
      @editor = Admin::EmailEditorPresenter.new(record: @template)
      render "admin/email_editor/show"
    end

    def update
      save_content(@template, content_params)
    end

    def destroy
      @template.destroy!
      redirect_to admin_email_templates_path, notice: t_context(".success"), status: :see_other
    end

    def duplicate
      redirect_to edit_admin_email_template_path(@template.copy!), notice: t_context(".success")
    end

    def preview
      render_email(@template)
    end

    private

    def set_template
      @template = NewsletterTemplate.find(params[:id])
    end
  end
end
