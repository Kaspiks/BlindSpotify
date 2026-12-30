# frozen_string_literal: true

module Newsletters
  # Counts opens and clicks ourselves, only in newsletters. The mail service could do it too, but then for every email,
  # and links that reset a password must not pass through anybody's counter.
  module Tracking
    class << self
      def add(html, delivery, urls)
        page = Nokogiri::HTML5(html)
        page.css("a[href]").each do |link|
          url = link["href"]
          next if link["data-untracked"] || !url.match?(%r{\Ahttps?://})

          link["href"] = urls.newsletter_click_url(token: verifier.generate([delivery.id, url], purpose: :click))
        end
        page.css("[data-untracked]").each { |link| link.delete("data-untracked") }
        pixel = page.create_element("img", src: urls.newsletter_open_url(token: verifier.generate(delivery.id, purpose: :open)), width: "1", height: "1", alt: "", style: "display:block;border:0")
        page.at("body").add_child(pixel)
        page.to_html
      end

      # [delivery id, address], or nil when the link was not made by us.
      def click(token)
        verifier.verified(token.to_s, purpose: :click)
      end

      def open(token)
        verifier.verified(token.to_s, purpose: :open)
      end

      private

      def verifier
        @verifier ||= ActiveSupport::MessageVerifier.new(Rails.application.key_generator.generate_key("newsletter tracking"), url_safe: true, serializer: JSON, digest: "SHA256")
      end
    end
  end
end
