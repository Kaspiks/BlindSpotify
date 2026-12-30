# frozen_string_literal: true

FactoryBot.define do
  factory :user do
    provider { "deezer" }
    sequence(:uid) { |n| "deezer_user_#{n}" }
    sequence(:email) { |n| "user#{n}@example.com" }
    sequence(:name) { |n| "Test User #{n}" }
    password { "password123" }
    confirmed_at { Time.current }
    admin { false }
    role { nil }
    spotify_access_token { "mock_access_token_#{SecureRandom.hex(16)}" }
    spotify_refresh_token { nil }
    spotify_token_expires_at { nil }
    spotify_product { nil }
    spotify_country { "US" }

    trait :admin do
      admin { true }
    end

    trait :with_role do
      role
    end

    trait :deezer do
      provider { "deezer" }
      sequence(:uid) { |n| "deezer_user_#{n}" }
    end

    trait :spotify do
      provider { "spotify" }
      sequence(:uid) { |n| "spotify_user_#{n}" }
      spotify_refresh_token { "mock_refresh_token_#{SecureRandom.hex(16)}" }
      spotify_token_expires_at { 1.hour.from_now }
      spotify_product { "premium" }
    end

    trait :expired_token do
      spotify_token_expires_at { 1.hour.ago }
    end

    trait :expiring_token do
      spotify_token_expires_at { 2.minutes.from_now }
    end

    trait :free_tier do
      spotify_product { "free" }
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
