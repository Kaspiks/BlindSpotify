# frozen_string_literal: true

module SongServer
  # Turns what the relay and Colab report into words for the person who has to do something about it.
  module Problem
    NO_GPU = /could not start or reach the GPU/i

    KNOWN = {
      /compute units|quota|billing/i => "no_units",
      /service unavailable|colab new failed/i => "no_gpu",
      /could not start or reach the GPU|GPU runtime (stopped|did not answer|is not running)|setup on the runtime/i => "gpu_lost",
      /did not answer|HTTP 5\d\d/i => "no_answer"
    }.freeze

    module_function

    def no_gpu?(message) = message.to_s.match?(NO_GPU)

    def explain(message)
      name = KNOWN.find { |pattern, _| message.to_s.match?(pattern) }&.last
      name ? I18n.t("song_server.problems.#{name}") : message.to_s
    end
  end
end
