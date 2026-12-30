# frozen_string_literal: true

RSpec.configure do |config|
  config.before(:suite) do
    DatabaseCleaner.clean_with(:truncation)
    Access::Setup.call
  end

  config.before(:each) do
    DatabaseCleaner.strategy = :transaction
  end

  config.before(:each, js: true) do
    DatabaseCleaner.strategy = :truncation
  end

  # Use truncation for tests that spawn threads (concurrent tests)
  config.before(:each, concurrent: true) do
    DatabaseCleaner.strategy = :truncation
  end

  config.before(:each) do
    DatabaseCleaner.start
    Current.reset
    # The permissions, the roles "player" and "group leader" and the tier "Standard", as in every installation.
    Access::Setup.call if Role.default.nil?
  end

  config.after(:each) do
    DatabaseCleaner.clean
  end
end
