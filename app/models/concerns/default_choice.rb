# frozen_string_literal: true

# One of them is for everybody who was given none. There is always exactly one, so it cannot be deleted or switched off;
# choosing another one takes over.
module DefaultChoice
  extend ActiveSupport::Concern

  included do
    before_save { self.class.where(is_default: true).where.not(id: id).update_all(is_default: false) if is_default? && is_default_changed? }
    before_destroy(prepend: true) { throw :abort if is_default? && errors.add(:base, :default_stays) }
    validate { errors.add(:base, :default_stays) if persisted? && is_default_changed?(from: true, to: false) }
  end

  class_methods do
    def default
      find_by(is_default: true)
    end
  end
end
