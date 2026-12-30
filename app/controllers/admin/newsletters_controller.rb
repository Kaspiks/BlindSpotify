# frozen_string_literal: true

module Admin
  class NewslettersController < BaseController
    include EditsNewsletterContent

    rate_limit to: 20, within: 1.hour, only: :test, name: "test", by: -> { current_user.id },
               with: -> { redirect_to admin_newsletter_path(params[:id]), alert: t("accounts.too_many_tries") }

    before_action :set_newsletter, except: %i[index new create]

    rescue_from NewsletterCampaign::NotPossible do |error|
      redirect_to admin_newsletter_path(@newsletter), alert: t("admin.newsletters.not_possible.#{error.message}"), status: :see_other
    end
    rescue_from ActiveRecord::RecordInvalid do |error|
      redirect_to admin_newsletter_path(@newsletter), alert: error.record.errors.full_messages.to_sentence, status: :see_other
    end

    def index
      @presenter = Admin::Newsletters::IndexPresenter.new(newsletters: NewsletterCampaign.recent.limit(200))
    end

    def new
      @templates = NewsletterTemplate.recent
    end

    def create
      newsletter = NewsletterCampaign.create!(name: t_context(".new_name", date: l(Date.current, format: :long)), **starting_content)
      redirect_to edit_admin_newsletter_path(newsletter)
    end

    def show
      @presenter = Admin::Newsletters::ShowPresenter.new(newsletter: @newsletter)
    end

    def edit
      return redirect_to admin_newsletter_path(@newsletter), alert: t("admin.newsletters.not_possible.not_editable") unless @newsletter.editable?

      @editor = Admin::EmailEditorPresenter.new(record: @newsletter)
      render "admin/email_editor/show"
    end

    def update
      # Locked, so nothing changes in a newsletter that is just being sent.
      @newsletter.with_lock do
        next render(json: { error: t("admin.newsletters.not_possible.not_editable") }, status: :conflict) unless @newsletter.editable?

        save_content(@newsletter, content_params.merge(params.require(:email).permit(:sender_name, :sender_email, :tracking).to_h))
      end
    end

    def destroy
      raise NewsletterCampaign::NotPossible, "still_sending" if @newsletter.sending?

      @newsletter.destroy!
      redirect_to admin_newsletters_path, notice: t_context(".success"), status: :see_other
    end

    def duplicate
      redirect_to edit_admin_newsletter_path(@newsletter.copy!), notice: t_context(".success")
    end

    def preview
      render_email(@newsletter)
    end

    # One email to one address, right now, so a mistake in the setup shows at once.
    def test
      email = params[:email].to_s.strip
      return redirect_to(admin_newsletter_path(@newsletter), alert: t("accounts.newsletter.invalid_email")) unless email.match?(NewsletterSubscriber::EMAIL)

      ::Newsletters::Postman.call(NewsletterMailer.test_issue(@newsletter, to: email), key: "test/#{SecureRandom.uuid}")
      redirect_to admin_newsletter_path(@newsletter), notice: t_context(".success", email: email)
    rescue ::Newsletters::Postman::Refused, ::Newsletters::Postman::Busy, ::Newsletters::Postman::LimitReached, ::Newsletters::Postman::NotSetUp => e
      redirect_to admin_newsletter_path(@newsletter), alert: t_context(".failure", reason: e.message)
    end

    def send_now
      @newsletter.send_now!(time_zone: params[:time_zone])
      redirect_to admin_newsletter_path(@newsletter), notice: t_context(".success"), status: :see_other
    end

    def schedule
      @newsletter.schedule!(at: params[:scheduled_at], time_zone: params[:time_zone], repeats: params[:repeats])
      redirect_to admin_newsletter_path(@newsletter), notice: t_context(".success"), status: :see_other
    end

    # Everybody who subscribed, or only those in the chosen groups.
    def audience
      @newsletter.choose_audience!(params[:audience], Array(params[:group_ids]))
      redirect_to admin_newsletter_path(@newsletter, anchor: "readers"), status: :see_other
    end

    def cancel
      @newsletter.cancel!
      redirect_to admin_newsletter_path(@newsletter), notice: t_context(".success"), status: :see_other
    end

    def stop
      @newsletter.stop!
      redirect_to admin_newsletter_path(@newsletter), notice: t_context(".success"), status: :see_other
    end

    def resume
      @newsletter.resume!
      redirect_to admin_newsletter_path(@newsletter), notice: t_context(".success"), status: :see_other
    end

    # Keeps the newsletter as a template.
    def keep
      template = NewsletterTemplate.create!(name: @newsletter.name, **@newsletter.content)
      redirect_to edit_admin_email_template_path(template), notice: t_context(".success"), status: :see_other
    end

    private

    def set_newsletter
      @newsletter = NewsletterCampaign.find(params[:id])
    end
  end
end
