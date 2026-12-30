# frozen_string_literal: true

# For everything the answers of Access are made of: a change counts at once, also later in the same request.
module ChangesAccess
  extend ActiveSupport::Concern

  included do
    after_save { Access.forget }
    after_destroy { Access.forget }
  end
end
