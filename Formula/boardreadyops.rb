class Boardreadyops < Formula
  desc "CI preflight for production-ready PCBs"
  homepage "https://github.com/oaslananka/boardreadyops"
  version "1.76.1"
  license "AGPL-3.0-only"

  # Release v1.76.1 checksums from SHA256SUMS, matched to published asset digests.
  # Regenerate with: gh release download v#{version} && sha256sum boardreadyops-* > SHA256SUMS
  on_macos do
    on_arm do
      url "https://github.com/oaslananka/boardreadyops/releases/download/v#{version}/boardreadyops-macos-arm64"
      sha256 "5191bbdf6dad3e5e4271a18dffb2c07240daf85b8e4a4ba4780bab3aaaf8bae0"
    end

    on_intel do
      url "https://github.com/oaslananka/boardreadyops/releases/download/v#{version}/boardreadyops-macos-x64"
      sha256 "ec6708995fe034ee7fa816e2bc54facd5f4fc3c71e8eda3045bd6485ad31b4fa"
    end
  end

  on_linux do
    on_arm do
      url "https://github.com/oaslananka/boardreadyops/releases/download/v#{version}/boardreadyops-linux-arm64"
      sha256 "c8ab3c22323ef6dd1b27be9461bc5d391d5d821fb9dddbdc846cc39c676c4626"
    end

    on_intel do
      url "https://github.com/oaslananka/boardreadyops/releases/download/v#{version}/boardreadyops-linux-x64"
      sha256 "afea058b61467bce837c29512f1cc77d3191bb09c726b42f53f1a94e67040aa3"
    end
  end

  def install
    bin.install Dir["boardreadyops-*"].first => "boardreadyops"
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/boardreadyops --version")
  end
end
