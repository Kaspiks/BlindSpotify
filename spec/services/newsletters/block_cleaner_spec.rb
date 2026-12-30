# frozen_string_literal: true

require "rails_helper"

RSpec.describe Newsletters::BlockCleaner do
  def clean(**block)
    described_class.call([block]).first
  end

  it "keeps the ready-made newsletters as they are" do
    Newsletters::StarterBlocks::ALL.each_value do |starter|
      described_class.call(starter[:blocks]).zip(starter[:blocks]).each { |cleaned, block| expect(cleaned).to include(block) }
    end
  end

  it "drops kinds and fields it does not know" do
    expect(described_class.call([{ type: "script" }, "x", nil])).to eq([])
    expect(clean(type: "heading", text: "Hi", onclick: "x").keys).to eq(%w[id type text level align color])
    expect(described_class.call("not json")).to eq([])
  end

  it "takes scripts and tricks out of the text" do
    html = clean(type: "text", html: <<~HTML)["html"]
      <p onclick="x()">Hi <script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">there</a></p>
      <iframe src="https://evil.example"></iframe><svg><style><img src=x onerror=alert(1)></style></svg><form><input></form>
      <p style="position:fixed;color:red;background:url(https://evil.example)">x</p>
    HTML
    expect(html).not_to match(/script|onerror|onclick|iframe|svg|<img|form|position|url|javascript/i)
    expect(html).to include("there")
  end

  it "keeps formatting that emails can show" do
    html = clean(type: "text", html: '<p style="text-align: center"><b>a</b> <span style="color: rgb(171, 36, 16); font-size: 20px; font-family: Georgia, &quot;Times New Roman&quot;, serif">b</span> <a href="blindjam.com/x">c</a></p>')["html"]
    expect(html).to include("text-align:center", "color:#AB2410", "font-size:20px", "font-family:Georgia, Times New Roman, serif", 'href="https://blindjam.com/x"', "<b>a</b>")
  end

  it "only takes links people can follow and pictures of our own" do
    expect(clean(type: "button", url: "javascript:alert(1)")["url"]).to eq("")
    expect(clean(type: "button", url: "data:text/html,x")["url"]).to eq("")
    expect(clean(type: "button", url: "//evil.example")["url"]).to eq("")
    expect(clean(type: "button", url: "hi@example.com")["url"]).to eq("mailto:hi@example.com")
    expect(clean(type: "image", src: "https://evil.example/pixel.gif")["src"]).to eq("")
    expect(clean(type: "image", src: "/email/../secret.png")["src"]).to eq("")
    expect(clean(type: "image", src: "/newsletter/images/abc123.png")["src"]).to eq("/newsletter/images/abc123.png")
  end

  it "gives every block an id of its own" do
    ids = described_class.call([{ type: "spacer", id: "a" }, { type: "spacer", id: "a" }, { type: "spacer", id: '"><x' }]).pluck("id")
    expect(ids.uniq.size).to eq(3)
    expect(ids).to all(match(/\A[\w-]+\z/))
  end
end
