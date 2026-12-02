class Boardreadyops < Formula
  desc "CI preflight for production-ready PCBs"
  homepage "https://github.com/oaslananka/boardreadyops"
  version "1.74.4"
  license "AGPL-3.0-only"

  # Release v1.74.4 checksums from SHA256SUMS, matched to published asset digests.
  # Regenerate with: gh release download v#{version} && sha256sum boardreadyops-* > SHA256SUMS
  on_macos do
    on_arm do
      url "https://github.com/oaslananka/boardreadyops/releases/download/v#{version}/boardreadyops-macos-arm64"
      sha256 "6063f1ee0761e77968298ff6ce24ae0c80dff7c35664d4fd125b8b7f1600e02f"
    end

    on_intel do
      url "https://github.com/oaslananka/boardreadyops/releases/download/v#{version}/boardreadyops-macos-x64"
      sha256 "217544ca1f5dee1afe3c07adfc5d57ea634779477526534ddeb3e578b967b20a"
    end
  end

  on_linux do
    on_arm do
      url "https://github.com/oaslananka/boardreadyops/releases/download/v#{version}/boardreadyops-linux-arm64"
      sha256 "63851fd7d6f835c3934059f01bfe239abb4cc01e23a3bff11a96bc98c7e6433f"
    end

    on_intel do
      url "https://github.com/oaslananka/boardreadyops/releases/download/v#{version}/boardreadyops-linux-x64"
      sha256 "f9d4100e3fb41172eed909b1fdae76b2db4964b6fe8eb2f6e0773bea1b48763b"
    end
  end

  def install
    bin.install Dir["boardreadyops-*"].first => "boardreadyops"
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/boardreadyops --version")
  end
end
