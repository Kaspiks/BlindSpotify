# frozen_string_literal: true

Rails.application.routes.draw do
  # Uploads go through our own forms. Rails would otherwise take files from anybody.
  post "rails/active_storage/direct_uploads", to: ->(_env) { [404, {}, []] }

  # Development-only login bypass (when OAuth providers unavailable)
  if Rails.env.development?
    get "dev/login", to: "dev_sessions#new", as: :dev_login
    post "dev/login", to: "dev_sessions#create", as: :dev_sessions
  end

  # Standard Devise routes for email/password authentication
  devise_for :users, controllers: {
    sessions: "users/sessions",
    registrations: "users/registrations",
    passwords: "users/passwords",
    confirmations: "users/confirmations"
  }
  devise_scope :user do
    get "users/check_email", to: "users/registrations#check_email", as: :check_email
    post "users/confirmation/finish", to: "users/confirmations#finish", as: :finish_user_confirmation
  end

  resource :profile, only: [:show, :update]

  # Newsletter
  resource :newsletter, only: [:show, :create]
  get "newsletter/confirm", to: "newsletter_confirmations#show", as: :newsletter_confirmation
  post "newsletter/confirm", to: "newsletter_confirmations#create"
  get "newsletter/unsubscribe", to: "newsletter_unsubscriptions#show", as: :newsletter_unsubscription
  post "newsletter/unsubscribe", to: "newsletter_unsubscriptions#create"
  # Addresses inside sent newsletters. They must keep working.
  get "newsletter/images/:token.:extension", to: "newsletter_images#show", as: :newsletter_image, format: false, constraints: { token: /\w+/, extension: /\w+/ }
  get "newsletter/o/:token", to: "newsletter_tracking#open", as: :newsletter_open, format: false, constraints: { token: %r{[^/]+} }
  get "newsletter/c/:token", to: "newsletter_tracking#click", as: :newsletter_click, format: false, constraints: { token: %r{[^/]+} }
  post "webhooks/resend", to: "webhooks/resend#create"

  # For the owner's assistant: reads groups and people. Off without ACCESS_API_TOKEN.
  get "api/access/groups", to: "api/access#groups"
  get "api/access/users", to: "api/access#users"
  get "api/access/user", to: "api/access#user"

  # Admin namespace for curator/admin functionality
  namespace :admin do
    root "dashboard#index"
    resources :users, only: [:index, :show, :edit, :update, :destroy]
    resources :roles
    resources :tiers, except: [:show] do
      post :duplicate, on: :member
    end
    resources :groups do
      member do
        post :duplicate
        post :archive
        post :restore
      end
      resources :members, only: [:create, :update, :destroy], controller: "group_members"
      resources :invitations, only: [:create]
    end
    resources :invitations, only: [:index, :new, :create] do
      member do
        post :revoke
        post :renew
      end
    end
    resources :content_shares, only: [:create, :update, :destroy] do
      post :move, on: :member
    end
    resources :access_events, only: [:index]
    resources :settings, only: [:index, :edit, :update]

    # Classifications management
    resources :classification_items, only: [:index]
    resources :classifications, only: [:show] do
      resources :classification_values, only: [:new, :create, :edit, :update]
    end

    # Playlist QR code management
    resources :playlists do
      resources :songs, only: [:index, :create, :destroy], controller: "playlist_songs"
      member do
        post :duplicate
        post :generate_qr_codes
        get :download_cards
        get :qr_status
      end

      resource :release_years, only: [:edit, :update], controller: "playlists/release_years_actions"

      resources :tracks, only: [] do
        member do
          get :qr_code
        end
      end
    end

    # Newsletters
    resources :email_templates, except: [:show] do
      member do
        post :duplicate
        get :preview
      end
    end
    resources :demos, except: [:show] do
      patch :groups, on: :collection
      patch :switch, on: :member
    end
    resources :newsletters do
      member do
        patch :audience
        get :preview
        post :duplicate
        post :test
        post :send_now
        post :schedule
        post :cancel
        post :stop
        post :resume
        post :keep
      end
    end
    resources :newsletter_subscribers, only: [:index, :destroy] do
      post :unsubscribe, on: :member
    end
    resources :email_previews, only: [:create, :show]
    resources :email_images, only: [:create]
    resources :email_saved_blocks, only: [:create, :destroy]

    resources :aruco_decks, only: [:index, :show, :new, :create, :update] do
      member do
        patch :assign_playlist
        post :generate_qr_codes
        get :download_cards
        get :qr_status
      end
    end
  end

  # Groups and the links that invite into them
  resources :groups, only: [:index, :show] do
    member do
      post :join
      delete :leave
    end
    resources :invitations, only: [:create, :destroy], controller: "groups/invitations"
  end
  resources :invites, only: [:index, :create, :destroy]

  # Songs for testers, see SongDemo. /demo is the link people have.
  get "demo", to: "demos#index", as: :demos
  constraints id: /\d+/ do
    get "demo/:id", to: "demos#show", as: :demo
    get "demo/:id/sound/:part", to: "demos#audio", as: :demo_audio, format: false, constraints: { part: /\w+/ }
    post "demo/:id/reveal", to: "demos#reveal", as: :demo_reveal
  end

  # The tutorial film and its steps
  get "how-to-play", to: "how_to_play#show", as: :how_to_play
  get "how-to-play/film/:cut", to: "how_to_play#film", as: :how_to_play_film, format: false, constraints: { cut: /wide|tall/ }

  get "how-to-import", to: "how_to_import#show", as: :how_to_import
  get "how-to-import/film/:cut", to: "how_to_import#film", as: :how_to_import_film, format: false, constraints: { cut: /wide|tall/ }

  get "invite/:token", to: "invitations#show", as: :invitation, format: false, constraints: { token: %r{[^/]+} }
  post "invite/:token", to: "invitations#create", format: false, constraints: { token: %r{[^/]+} }
  get "decks/:id/cards", to: "decks#cards", as: :deck_cards

  # Playlists
  resources :playlists, only: [:index, :show, :new, :create, :destroy] do
    member do
      post :import
      get "stems/:stem_id", action: :download_stem, as: :download_stem
      post :split_stems
      delete :split_stems, action: :stop_stems
      get :status
      get :cards
    end
    resource :years, only: [:edit, :update], controller: "playlists/years"
  end

  # Game mode - blind track guessing
  resources :games, only: [:index, :new, :create, :show] do
    member do
      post :next_track
      post :reveal
      patch :abandon
    end
  end

  # Live Room / Party Mode (guest join by code)
  get "join", to: "rooms/join_codes#show", as: :join_code
  get "r/:code/join", to: "rooms/join_actions#new", as: :new_room_join, constraints: { code: /[A-Za-z0-9]{6}/ }
  post "r/:code/join", to: "rooms/join_actions#create", as: :room_join_submit, constraints: { code: /[A-Za-z0-9]{6}/ }
  get "r/:code", to: "rooms#show", as: :room_join, constraints: { code: /[A-Za-z0-9]{6}/ }
  # Shared TV screen for a room: runs the game and plays the music
  get "r/:code/tv", to: "rooms#tv", as: :room_tv, constraints: { code: /[A-Za-z0-9]{6}/ }
  resources :rooms, only: [:new, :create] do
    scope module: :rooms do
      resources :play_track_actions, only: [:new, :create]
      resources :reveal_actions, only: [:new, :create]
      resources :next_actions, only: [:new, :create]
      resource :random_track, only: [:show], controller: "random_tracks"
    end
  end

  get "games/:game_id/audio/:token", to: "round_audio#game", as: :game_audio
  get "rooms/:room_id/audio/:token(/:layer)", to: "round_audio#room", as: :room_audio

  # Track playback via QR code token
  get "q/:token", to: "tracks#play", as: :track_qr
  get "q/:token/preview_stream", to: "tracks#preview_stream", as: :track_preview_stream
  get "q/:token/layers/:name", to: "tracks#layer", as: :track_layer, constraints: { name: /[a-z]+/ }
  get "q/:token/playback", to: "tracks#playback", as: :track_playback
  get "q/:token/refresh_preview", to: "tracks#refresh_preview", as: :refresh_track_preview
  # Dynamic deck: slot resolves to track (allows reassigning cards to different playlists)
  get "q/d/:deck_id/:position", to: "tracks#play_by_deck_slot", as: :track_qr_deck_slot
  post "q/:token/deck_scan", to: "tracks/deck_scan_actions#create", as: :deck_scan

  # Pattern B: state snapshot API (clients can request state, or receive via RoomSessionChannel)
  get "r/:code/state", to: "rooms/state#show", as: :room_state, constraints: { code: /[A-Za-z0-9]{6}/ }

  # ActionCable for RoomSessionChannel
  mount ActionCable.server => "/cable"

  # Health check for deployment
  get "up" => "rails/health#show", as: :rails_health_check

  root "home#index"
end
