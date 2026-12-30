# frozen_string_literal: true

# ArUco decks for players. They are listed with the playlists.
class DecksController < ApplicationController
  def cards
    deck = Access.for(current_user).decks(:print).find(params[:id])
    return redirect_to playlists_path, alert: t_context(".not_ready") unless deck.qr_cards_pdf.attached?

    send_data deck.qr_cards_pdf.download, filename: "#{deck.name.parameterize.presence || "deck"}-cards.pdf", type: "application/pdf"
  end
end
