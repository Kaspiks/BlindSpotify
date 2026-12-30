# frozen_string_literal: true

# A picture for newsletters. Its address holds a random token and never changes, because sent emails keep using it.
class NewsletterImage < ApplicationRecord
  # The formats every email program can show. SVG is left out: it can carry scripts.
  EXTENSIONS = { "image/png" => "png", "image/jpeg" => "jpg", "image/gif" => "gif" }.freeze
  MAX_SIZE = 5.megabytes

  has_one_attached :file
  has_secure_token :token, length: 32

  validates :extension, inclusion: { in: EXTENSIONS.values }

  # The type comes from the bytes of the file, not from its name or from what the browser says.
  def self.add(upload)
    return new.tap { |image| image.errors.add(:base, :missing) } unless upload.respond_to?(:tempfile)

    type = Marcel::MimeType.for(upload.tempfile)
    image = new(extension: EXTENSIONS[type])
    if image.extension.nil?
      image.errors.add(:base, :wrong_type)
    elsif upload.size > MAX_SIZE
      image.errors.add(:base, :too_large)
    else
      upload.tempfile.rewind
      image.file.attach(io: upload.tempfile, filename: "newsletter.#{image.extension}", content_type: type, identify: false)
      image.save
    end
    image
  end

  def path
    "/newsletter/images/#{token}.#{extension}"
  end

  def content_type
    EXTENSIONS.key(extension)
  end
end

# == Schema Information
#
# Table name: newsletter_images
#
#  id         :bigint           not null, primary key
#  extension  :string           not null
#  token      :string           not null
#  created_at :datetime         not null
#  updated_at :datetime         not null
#
# Indexes
#
#  index_newsletter_images_on_token  (token) UNIQUE
#
