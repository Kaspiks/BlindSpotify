# frozen_string_literal: true

# Nickname, gender, year of birth and country. Only the nickname is for other players; the rest is seen by the person
# and by admins. Accounts from before this have none of it, so it is only checked where people fill it in:
# save(context: :profile).
module HasProfile
  extend ActiveSupport::Concern

  GENDERS = %w[woman man nonbinary undisclosed].freeze
  NICKNAME_LENGTH = 30
  FIRST_BIRTH_YEAR = 1900
  # Characters nobody sees, which can turn the text around them or make an empty name look filled in.
  INVISIBLE = /[\p{Cc}\u00AD\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/

  included do
    normalizes :name, with: ->(name) { name.gsub(/[\t\r\n]/, " ").gsub(INVISIBLE, "").squish }
    normalizes :country, with: ->(code) { code.strip.upcase.presence }

    with_options on: :profile do
      validates :name, presence: true, length: { maximum: NICKNAME_LENGTH }
      validates :name, format: { without: URI::MailTo::EMAIL_REGEXP, message: :an_address }
      validates :gender, inclusion: { in: GENDERS, message: :not_chosen }
      validates :birth_year, numericality: { only_integer: true, greater_than_or_equal_to: FIRST_BIRTH_YEAR, less_than_or_equal_to: ->(_) { Date.current.year }, message: :not_a_year }, allow_nil: true
      validates :country, inclusion: { in: ->(_) { HasProfile.countries.keys }, message: :unknown }, allow_nil: true
    end
  end

  # { "LV" => "Latvia", ... }
  def self.countries
    I18n.t("countries").transform_keys(&:to_s)
  end

  # What other players see. Without a nickname it is the part of the address before the @, never the whole address.
  def nickname
    return name if name.present? && !name.match?(URI::MailTo::EMAIL_REGEXP)

    (name.presence || email).to_s.split("@").first.presence
  end

  def country_name
    HasProfile.countries[country]
  end
end
