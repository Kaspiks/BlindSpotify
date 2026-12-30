# frozen_string_literal: true

# What the editors of templates and newsletters share.
module EditsNewsletterContent
  extend ActiveSupport::Concern

  private

  # `from`: "blank", the name of a ready-made one, or "template-12".
  def starting_content
    from = params[:from].to_s
    if (template = NewsletterTemplate.find_by(id: from[/\Atemplate-(\d+)\z/, 1]))
      template.content
    elsif (starter = Newsletters::StarterBlocks::ALL[from])
      starter.slice(:subject, :preheader, :blocks).deep_dup
    else
      { subject: "", preheader: "", blocks: [] }
    end
  end

  def content_params
    params.require(:email).permit(:name, :subject, :preheader, :lock_version, blocks: {}).to_h.tap do |kept|
      # The fields differ per kind of block, so they are checked by Newsletters::BlockCleaner and not here.
      kept[:blocks] = params[:email][:blocks].map { |block| block.respond_to?(:to_unsafe_h) ? block.to_unsafe_h : nil } if params[:email][:blocks].is_a?(Array)
    end
  end

  # The editor saves by itself while somebody writes, so the answers are short.
  def save_content(record, attributes)
    if record.update(attributes)
      render json: { lock_version: record.lock_version }
    else
      render json: { error: record.errors.full_messages.to_sentence }, status: :unprocessable_entity
    end
  rescue ActiveRecord::StaleObjectError
    render json: { error: t("admin.email_editor.show.changed_elsewhere"), stale: true }, status: :conflict
  end

  def render_email(content, editing: false)
    response.headers["X-Robots-Tag"] = "noindex"
    html = NewsletterMailer.preview(content, editing: editing).html_part.decoded
    # Light or dark as chosen here, not as the computer of the administrator is set.
    html = html.gsub("(prefers-color-scheme: dark)", params[:dark] == "1" ? "all" : "not all")
    # Pictures come from wherever this page came from.
    html = html.gsub(%(src="#{helpers.email_url("/")}), 'src="/')
    render html: html.html_safe, layout: false # rubocop:disable Rails/OutputSafety
  end
end
