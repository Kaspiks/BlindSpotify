# frozen_string_literal: true

class User < ApplicationRecord
  include ChangesAccess
  include HasAccessRules
  include HasProfile

  # Using database authentication (email/password)
  devise :database_authenticatable, :registerable, :rememberable, :validatable, :confirmable, :recoverable, :lockable

  belongs_to :role, optional: true
  belongs_to :tier, optional: true
  has_many :group_memberships, dependent: :destroy
  has_many :groups, through: :group_memberships
  has_many :content_shares, -> { order(:position, :id) }, as: :grantee, dependent: :destroy, inverse_of: :grantee
  has_many :playlists, dependent: :destroy
  has_many :games, dependent: :destroy
  has_many :rooms, foreign_key: :host_id, dependent: :destroy

  # Links work in the name of whoever made them, so they end with the account.
  before_destroy(prepend: true) { GroupInvitation.where(created_by: self, revoked_at: nil).update_all(revoked_at: Time.current) }

  # uid/provider only required for OAuth users (optional now)
  validates :uid, uniqueness: { scope: :provider }, allow_nil: true

  scope :admins, -> { where(admin: true) }
  scope :with_role, ->(role_name) { joins(:role).where(roles: { name: role_name }) }
  scope :spotify_users, -> { where(provider: "spotify") }
  scope :deezer_users, -> { where(provider: "deezer") }

  searchable_text_column :email
  searchable_text_column :name

  sortable_by(
    columns: [:email, :name, :created_at],
    defaults: { column: :created_at, direction: :desc }
  )

  def admin?
    admin == true
  end

  def access
    Access.for(self)
  end

  def has_permission?(permission_code)
    access.can?(permission_code)
  end

  # Their subscription, unless it has ended.
  def current_tier
    tier unless tier_ended?
  end

  def tier_ended?
    tier.present? && tier_ends_at&.past? || false
  end

  def suspended?
    suspended_at.present?
  end

  # Devise asks on every request, so suspending also ends the visits that are open.
  def active_for_authentication?
    super && !suspended?
  end

  def inactive_message
    suspended? ? :suspended : super
  end

  def role_name
    role&.name || "No Role"
  end

  def display_name
    name.presence || email.presence || "#{provider.titleize} User"
  end

  def spotify?
    provider == "spotify"
  end

  def deezer?
    provider == "deezer"
  end

  # Emails go out after the page has answered, so its speed does not tell whether an address has an account.
  def send_devise_notification(notification, *args)
    message = devise_mailer.public_send(notification, self, *args)
    ActiveRecord.after_all_transactions_commit { message.deliver_later }
  end

  # The newsletter box of the sign-up form, once the address turns out to be theirs.
  def after_confirmation
    super
    NewsletterSubscriber.where(source: "sign_up", confirmed_at: nil).find_by(email: email)&.confirm!
  end

  # Token expiration checks (works for both providers)
  def access_token_expired?
    return true if token_expires_at.nil?

    token_expires_at < Time.current
  end

  def access_token_expiring_soon?
    return true if token_expires_at.nil?

    token_expires_at < 5.minutes.from_now
  end

  # Unified token fields (aliased from spotify_ fields for backward compatibility)
  def access_token
    spotify_access_token
  end

  def refresh_token
    spotify_refresh_token
  end

  def token_expires_at
    spotify_token_expires_at
  end

  def update_tokens!(access_token:, refresh_token: nil, expires_at:)
    update!(
      spotify_access_token: access_token,
      spotify_refresh_token: refresh_token || self.refresh_token,
      spotify_token_expires_at: expires_at
    )
  end

  # Legacy aliases for Spotify-specific code
  alias_method :spotify_token_expired?, :access_token_expired?
  alias_method :spotify_token_expiring_soon?, :access_token_expiring_soon?

  def update_spotify_tokens!(access_token:, refresh_token: nil, expires_at:)
    update_tokens!(access_token: access_token, refresh_token: refresh_token, expires_at: expires_at)
  end

  class << self
    def from_omniauth(auth)
      case auth.provider
      when "spotify"
        from_spotify_omniauth(auth)
      when "deezer"
        from_deezer_omniauth(auth)
      else
        raise "Unknown provider: #{auth.provider}"
      end
    end

    def from_spotify_omniauth(auth)
      user = find_or_initialize_by(provider: auth.provider, uid: auth.uid)

      user.assign_attributes(
        email: auth.info.email,
        name: auth.info.name || auth.info.display_name,
        image_url: auth.info.image,
        spotify_access_token: auth.credentials.token,
        spotify_refresh_token: auth.credentials.refresh_token,
        spotify_token_expires_at: auth.credentials.expires_at ? Time.at(auth.credentials.expires_at) : nil,
        spotify_product: auth.extra&.raw_info&.product,
        spotify_country: auth.extra&.raw_info&.country
      )

      user.save!
      user
    end

    def from_deezer_omniauth(auth)
      user = find_or_initialize_by(provider: auth.provider, uid: auth.uid)

      user.assign_attributes(
        email: auth.info.email,
        name: auth.info.name,
        image_url: auth.info.image,
        spotify_access_token: auth.credentials.token, # Reusing field for Deezer token
        spotify_refresh_token: nil, # Deezer tokens don't expire/refresh the same way
        spotify_token_expires_at: auth.credentials.expires_at ? Time.at(auth.credentials.expires_at) : nil,
        spotify_product: nil,
        spotify_country: auth.extra&.raw_info&.country
      )

      user.save!
      user
    end
  end
end

# == Schema Information
#
# Table name: users
#
#  id                                                                                      :bigint           not null, primary key
#  admin                                                                                   :boolean          default(FALSE), not null
#  birth_year                                                                              :integer
#  confirmation_sent_at                                                                    :datetime
#  confirmation_token                                                                      :string
#  confirmed_at                                                                            :datetime
#  country(Two-letter ISO code)                                                            :string
#  email                                                                                   :string
#  encrypted_password                                                                      :string
#  failed_attempts                                                                         :integer          default(0), not null
#  gender(woman, man, nonbinary or undisclosed. Empty: never asked)                        :string
#  image_url                                                                               :string
#  invitation_key(The invitation they signed up with, used once their address is verified) :string
#  locked_at                                                                               :datetime
#  name                                                                                    :string
#  provider                                                                                :string
#  remember_created_at                                                                     :datetime
#  reset_password_sent_at                                                                  :datetime
#  reset_password_token                                                                    :string
#  spotify_access_token                                                                    :text
#  spotify_country                                                                         :string
#  spotify_product                                                                         :string
#  spotify_refresh_token                                                                   :text
#  spotify_token_expires_at                                                                :datetime
#  suspended_at                                                                            :datetime
#  tier_ends_at(Empty: no end. After it the default tier counts)                           :datetime
#  uid                                                                                     :string
#  unconfirmed_email(New address that waits for its own verification)                      :string
#  created_at                                                                              :datetime         not null
#  updated_at                                                                              :datetime         not null
#  role_id                                                                                 :bigint
#  tier_id                                                                                 :bigint
#
# Indexes
#
#  index_users_on_confirmation_token    (confirmation_token) UNIQUE
#  index_users_on_email                 (email) UNIQUE
#  index_users_on_provider_and_uid      (provider,uid) UNIQUE
#  index_users_on_reset_password_token  (reset_password_token) UNIQUE
#  index_users_on_role_id               (role_id)
#  index_users_on_tier_id               (tier_id)
#
# Foreign Keys
#
#  fk_rails_...  (role_id => roles.id)
#  fk_rails_...  (tier_id => tiers.id)
#
