# frozen_string_literal: true

require "rails_helper"

RSpec.describe SongServer::StemWork do
  it "limits workers and preserves the order of the input" do
    lock = Mutex.new
    active = peak = 0
    results = described_class.map([4, 3, 2, 1]) do |n|
      lock.synchronize { peak = [peak, active += 1].max }
      sleep(0.01 * n)
      lock.synchronize { active -= 1 }
      n * 2
    end
    expect(results).to eq([8, 6, 4, 2])
    expect(peak).to eq(2)
  end

  it "waits for other writers before propagating a failed download" do
    writes = Queue.new
    expect do
      described_class.map([1, 2]) do |n|
        raise SongServer::Client::Unavailable, "Interrupted" if n == 1

        sleep(0.02)
        writes << n
      end
    end.to raise_error(SongServer::Client::Unavailable, "Interrupted")
    expect(writes.pop(true)).to eq(2)
  end
end
