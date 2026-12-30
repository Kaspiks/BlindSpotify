require "active_support/core_ext/integer/time"

Rails.application.configure do
  # Settings specified here will take precedence over those in config/application.rb.

  # Code is not reloaded between requests.
  config.enable_reloading = false

  # Eager load code on boot for better performance and memory savings (ignored by Rake tasks).
  config.eager_load = true

  # Full error reports are disabled.
  config.consider_all_requests_local = false

  # Turn on fragment caching in view templates.
  config.action_controller.perform_caching = true

  # Cache assets for far-future expiry since they are all digest stamped.
  config.public_file_server.headers = { "cache-control" => "public, max-age=#{1.year.to_i}" }

  # Enable serving of images, stylesheets, and JavaScripts from an asset server.
  # config.asset_host = "http://assets.example.com"


  config.active_storage.service = ENV.fetch("ACTIVE_STORAGE_SERVICE", "local").to_sym

  # Assume all access to the app is happening through a SSL-terminating reverse proxy.
  # Disable with FORCE_SSL=false when running without HTTPS (e.g. IP-only access).
  config.assume_ssl = ENV.fetch("FORCE_SSL", "true") == "true"

  # Force all access to the app over SSL, use Strict-Transport-Security, and use secure cookies.
  config.force_ssl = ENV.fetch("FORCE_SSL", "true") == "true"

  # Skip http-to-https redirect for the default health check endpoint.
  # config.ssl_options = { redirect: { exclude: ->(request) { request.path == "/up" } } }

  # Log to STDOUT with the current request id as a default log tag.
  config.log_tags = [ :request_id ]
  config.logger   = ActiveSupport::TaggedLogging.logger(STDOUT)

  # Change to "debug" to log everything (including potentially personally-identifiable information!)
  config.log_level = ENV.fetch("RAILS_LOG_LEVEL", "info")

  # Prevent health checks from clogging up the logs.
  config.silence_healthcheck_path = "/up"

  # Don't log any deprecations.
  config.active_support.report_deprecations = false

  # Sign-ins are kept on the server, so signing out really ends them, also for a copied cookie.
  if ENV["REDIS_SESSION_STORE_URL"].present?
    config.session_store :redis_store, servers: ["#{ENV["REDIS_SESSION_STORE_URL"]}/session"], key: "_blindjam_session",
                         expire_after: 2.weeks, secure: config.force_ssl, httponly: true, same_site: :lax, threadsafe: true
  end

  # Shared by all web processes: the rate limits of the login pages count here.
  if ENV["REDIS_CACHE_URL"].present?
    config.cache_store = :redis_cache_store, { url: ENV["REDIS_CACHE_URL"], namespace: "cache" }
  end

  # Jobs run in threads of the web server and are lost when it restarts. Those that must not get lost (emails,
  # newsletters) wait in the database instead: see LastingJob.
  config.active_job.queue_adapter = :async
  # Finished jobs hold links to reset passwords, so they are deleted.
  config.solid_queue.preserve_finished_jobs = false

  # Ignore bad email addresses and do not raise email delivery errors.
  # Set this to true and configure the email server for immediate delivery to raise delivery errors.
  # config.action_mailer.raise_delivery_errors = false

  # Set host to be used by links generated in mailer templates, QR codes, and share links.
  default_url_options = {
    host: ENV.fetch("APP_HOST", "example.com"),
    protocol: ENV.fetch("FORCE_SSL", "true") == "true" ? "https" : "http"
  }
  config.action_controller.default_url_options = default_url_options
  config.action_mailer.default_url_options = default_url_options

  # Emails go out through Resend, from an address of blindjam.com (docs/email.md).
  config.action_mailer.raise_delivery_errors = true
  config.action_mailer.delivery_method = :smtp
  config.action_mailer.smtp_settings = {
    address: "smtp.resend.com",
    port: 587,
    user_name: "resend",
    password: ENV["RESEND_API_KEY"],
    authentication: :plain,
    enable_starttls: true,
    open_timeout: 10,
    read_timeout: 20
  }

  # Enable locale fallbacks for I18n (makes lookups for any locale fall back to
  # the I18n.default_locale when a translation cannot be found).
  config.i18n.fallbacks = true

  # Do not dump schema after migrations.
  config.active_record.dump_schema_after_migration = false

  # Only use :id for inspections in production.
  config.active_record.attributes_for_inspect = [ :id ]

  # Enable DNS rebinding protection and other `Host` header attacks.
  # Allow cloud platform hosts and custom domain
  config.hosts = [
    ENV["APP_HOST"],
    "blindjam.com",
    "www.blindjam.com",
    "localhost"
  ].compact

  # Skip DNS rebinding protection for the default health check endpoint.
  config.host_authorization = { exclude: ->(request) { request.path == "/up" } }

  # ActionCable: allow WebSocket connections from the production domain.
  config.action_cable.allowed_request_origins = [
    "https://blindjam.com",
    "https://www.blindjam.com"
  ]
end
