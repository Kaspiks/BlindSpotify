# frozen_string_literal: true

FactoryBot.define do
  factory :group do
    sequence(:name) { |n| "Group #{n}" }

    trait(:open) { joining { "open" } }
    trait(:closed) { joining { "closed" } }
  end

  factory :group_membership do
    group
    user
  end

  factory :group_invitation do
    group
    created_by { association(:user, :admin) }
  end

  factory :content_share do
    grantee { association(:group) }
    item { association(:playlist, :completed) }
  end

  factory :tier do
    sequence(:name) { |n| "Tier #{n}" }
  end

  factory :aruco_deck do
    sequence(:name) { |n| "Deck #{n}" }
    slots_count { 3 }
  end
end
