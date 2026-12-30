# frozen_string_literal: true

# A newsletter on its way: written, planned, sent, and counted.
class NewsletterCampaign < ApplicationRecord
  include NewsletterContent

  STATUSES = %w[draft scheduled sending sent failed].freeze
  AUDIENCES = %w[everybody groups].freeze
  REPEATS = { "never" => nil, "daily" => :days, "weekly" => :weeks, "monthly" => :months }.freeze

  class NotPossible < StandardError; end

  belongs_to :first_campaign, class_name: "NewsletterCampaign", optional: true
  has_many :deliveries, class_name: "NewsletterDelivery", foreign_key: :campaign_id, dependent: :delete_all, inverse_of: :campaign

  has_and_belongs_to_many :groups, join_table: "newsletter_campaign_groups", foreign_key: :campaign_id

  normalizes :sender_name, with: ->(name) { name.to_s.gsub(/[[:cntrl:]<>"]/, " ").squish }
  normalizes :sender_email, with: ->(email) { email.to_s.strip.downcase }

  validates :status, inclusion: { in: STATUSES }
  validates :audience, inclusion: { in: AUDIENCES }
  validates :repeats, inclusion: { in: REPEATS.keys }
  validates :sender_name, presence: true, length: { maximum: 60 }
  validates :sender_email, format: { with: NewsletterSubscriber::EMAIL }
  validate :sender_on_our_domain
  validate :known_time_zone
  validate :ready_to_send, unless: :draft?

  after_initialize :set_sender, if: :new_record?

  scope :recent, -> { order(Arel.sql("COALESCE(newsletter_campaigns.started_at, newsletter_campaigns.scheduled_at, newsletter_campaigns.updated_at) DESC")) }
  scope :due, -> { where(status: "scheduled").where(scheduled_at: ..Time.current) }
  scope :waiting_for_worker, lambda {
    where(status: "sending").where("retry_at IS NULL OR retry_at <= :now", now: Time.current)
                            .where("lease_until IS NULL OR lease_until < :now", now: Time.current)
  }

  STATUSES.each { |name| define_method(:"#{name}?") { status == name } }

  def self.sender_domain
    Mail::Address.new(Devise.mailer_sender).domain
  end

  def editable?
    draft? || scheduled?
  end

  def repeating?
    repeats != "never"
  end

  def zone
    ActiveSupport::TimeZone[time_zone] || ActiveSupport::TimeZone["UTC"]
  end

  def local_scheduled_at
    scheduled_at&.in_time_zone(zone)
  end

  def sender
    Mail::Address.new.tap { |address| address.address = sender_email; address.display_name = sender_name }.format
  end

  def ready_problems
    problems = []
    problems << :no_subject if subject.blank?
    problems << :no_blocks if blocks.blank?
    problems << :no_groups if for_groups? && groups.all?(&:archived?)
    problems
  end

  def for_groups?
    audience == "groups"
  end

  # Members of the chosen groups whose account counts.
  def members
    User.where.not(confirmed_at: nil).where(suspended_at: nil).where(id: GroupMembership.where(group_id: groups.active.select(:id)).select(:user_id))
  end

  # Who would get it now. A group never adds anybody: only people who subscribed themselves get newsletters.
  def readers
    active = NewsletterSubscriber.active
    for_groups? ? active.where(email: members.select("LOWER(TRIM(users.email))")) : active
  end

  def choose_audience!(audience, group_ids)
    with_lock do
      raise NotPossible, "not_editable" unless editable?

      self.groups = audience == "groups" ? Group.active.where(id: group_ids) : []
      update!(audience: audience)
    end
  end

  # `at` is a time like "2027-01-05T18:00" as the clock shows it in `time_zone`.
  def schedule!(at:, time_zone:, repeats: "never")
    with_lock do
      raise NotPossible, "not_editable" unless editable?

      self.time_zone = time_zone.presence || "UTC"
      time = zone.parse(at.to_s) rescue nil # rubocop:disable Style/RescueModifier
      raise NotPossible, "bad_time" if time.nil?
      raise NotPossible, "past_time" if time <= Time.current

      update!(status: "scheduled", scheduled_at: time, repeats: repeats.presence || "never", repeats_since: time, problem: nil)
    end
    NewsletterClockJob.set(wait_until: scheduled_at).perform_later
  end

  def send_now!(time_zone: nil)
    with_lock do
      raise NotPossible, "not_editable" unless editable?
      raise NotPossible, for_groups? ? "nobody_in_groups" : "nobody" unless readers.exists?

      self.time_zone = time_zone if ActiveSupport::TimeZone[time_zone.to_s]
      update!(status: "scheduled", scheduled_at: Time.current, repeats: "never", problem: nil)
    end
    start!
  end

  # Back to a draft. A repeating newsletter stops repeating.
  def cancel!
    with_lock do
      raise NotPossible, "not_scheduled" unless scheduled?

      update!(status: "draft", scheduled_at: nil, repeats: "never", repeats_since: nil)
    end
  end

  # Decides who gets it, once. The row lock lets only one caller through.
  def start!
    started = with_lock do
      next false unless scheduled? && scheduled_at <= Time.current

      plan_next_repeat
      now = Time.current
      self.class.connection.exec_update(self.class.sanitize_sql([<<~SQL.squish, { id: id, now: now }]))
        INSERT INTO newsletter_deliveries (campaign_id, subscriber_id, created_at, updated_at)
        SELECT :id, readers.id, :now, :now FROM (#{readers.select(:id).to_sql}) AS readers
        ON CONFLICT DO NOTHING
      SQL
      anybody = deliveries.exists?
      update_columns(status: anybody ? "sending" : "failed", started_at: now, finished_at: (now unless anybody),
                     problem: (I18n.t("admin.newsletters.problems.#{for_groups? ? "nobody_in_groups" : "nobody"}") unless anybody), updated_at: now)
      anybody
    end
    NewsletterSendJob.perform_later(id) if started
    started
  end

  def stop!
    with_lock do
      raise NotPossible, "not_sending" unless sending?

      update_columns(status: "failed", finished_at: Time.current, problem: I18n.t("admin.newsletters.problems.stopped"), updated_at: Time.current)
    end
  end

  # Goes on with everybody who has not got it yet.
  def resume!
    with_lock do
      raise NotPossible, "not_failed" unless failed? && deliveries.where(status: %w[pending sending failed]).exists?

      deliveries.where(status: "failed", bounced_at: nil).update_all(status: "pending", error: nil, attempts: 0)
      update_columns(status: "sending", finished_at: nil, problem: nil, retry_at: nil, updated_at: Time.current)
    end
    NewsletterSendJob.perform_later(id)
  end

  def copy!
    self.class.create!(name: I18n.t("admin.newsletters.copy_of", name: name).truncate(120), sender_name: sender_name,
                       sender_email: sender_email, tracking: tracking, time_zone: time_zone, audience: audience, groups: groups, **content)
  end

  def counts
    @counts ||= begin
      row = deliveries.pick(
        Arel.sql("COUNT(*)"), Arel.sql("COUNT(*) FILTER (WHERE status = 'sent')"), Arel.sql("COUNT(delivered_at)"),
        Arel.sql("COUNT(*) FILTER (WHERE status = 'failed' OR bounced_at IS NOT NULL)"), Arel.sql("COUNT(opened_at)"),
        Arel.sql("COUNT(clicked_at)"), Arel.sql("COUNT(*) FILTER (WHERE status IN ('pending', 'sending'))"),
        Arel.sql("COUNT(*) FILTER (WHERE status = 'skipped')"), Arel.sql("COUNT(complained_at)")
      )
      %i[total sent delivered failed opened clicked waiting skipped complained].zip(row).to_h
    end
  end

  private

  def set_sender
    address = Mail::Address.new(Devise.mailer_sender)
    self.sender_name = address.display_name || "BlindJam" if sender_name.blank?
    self.sender_email = address.address if sender_email.blank?
  end

  # Counted from the first one, so the 31st stays the 31st where a month has one, and 18:00 stays 18:00 in summer.
  def plan_next_repeat
    # A repeat for groups that are all gone ends here.
    return unless repeating? && ready_problems.empty?

    first = (repeats_since || scheduled_at).in_time_zone(zone)
    steps = 1
    steps += 1 while first.advance(REPEATS.fetch(repeats) => steps) <= [Time.current, scheduled_at].max
    copy = self.class.new(name: name, sender_name: sender_name, sender_email: sender_email, tracking: tracking, time_zone: time_zone,
                          audience: audience, groups: groups, **content)
    copy.assign_attributes(status: "scheduled", scheduled_at: first.advance(REPEATS.fetch(repeats) => steps), repeats: repeats,
                           repeats_since: first, first_campaign_id: first_campaign_id || id)
    copy.save!
  end

  def sender_on_our_domain
    return if sender_email.to_s.split("@").last == self.class.sender_domain

    errors.add(:sender_email, :foreign_domain, domain: self.class.sender_domain)
  end

  def known_time_zone
    errors.add(:time_zone, :invalid) unless ActiveSupport::TimeZone[time_zone.to_s]
  end

  def ready_to_send
    ready_problems.each { |problem| errors.add(:base, problem) }
  end
end

# == Schema Information
#
# Table name: newsletter_campaigns
#
#  id                            :bigint           not null, primary key
#  audience(everybody or groups) :string           default("everybody"), not null
#  blocks                        :jsonb            not null
#  finished_at                   :datetime
#  lease_until                   :datetime
#  lock_version                  :integer          default(0), not null
#  name                          :string           not null
#  preheader                     :string           default(""), not null
#  problem                       :string
#  repeats                       :string           default("never"), not null
#  repeats_since                 :datetime
#  retry_at                      :datetime
#  scheduled_at                  :datetime
#  sender_email                  :string           not null
#  sender_name                   :string           not null
#  started_at                    :datetime
#  status                        :string           default("draft"), not null
#  subject                       :string           default(""), not null
#  time_zone                     :string           default("UTC"), not null
#  tracking                      :boolean          default(TRUE), not null
#  created_at                    :datetime         not null
#  updated_at                    :datetime         not null
#  first_campaign_id             :bigint
#
# Indexes
#
#  index_newsletter_campaigns_on_first_campaign_id  (first_campaign_id)
#  index_newsletter_campaigns_on_status             (status)
#  index_newsletter_campaigns_once_per_repeat       (first_campaign_id,scheduled_at) UNIQUE
#
# Foreign Keys
#
#  fk_rails_...  (first_campaign_id => newsletter_campaigns.id) ON DELETE => nullify
#
