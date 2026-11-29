class Boardreadyops < Formula
  desc "CI preflight for production-ready PCBs"
  homepage "https://github.com/oaslananka/boardreadyops"
  version "1.74.1"
  license "AGPL-3.0-only"

  # Release v1.74.1 checksums from SHA256SUMS, matched to published asset digests.
  # Regenerate with: gh release download v#{version} && sha256sum boardreadyops-* > SHA256SUMS
  on_macos do
    on_arm do
      url "https://github.com/oaslananka/boardreadyops/releases/download/v#{version}/boardreadyops-macos-arm64"
      sha256 "a500ddab768319d33c6a1c6efbf27f081a494df29e58e7671a5ba64104e48bc8"
    end

    on_intel do
      url "https://github.com/oaslananka/boardreadyops/releases/download/v#{version}/boardreadyops-macos-x64"
      sha256 "8315d7edd81b01ef5e9c49c65d6f3ef104c559c535b88411eca4c4142a21a92a"
    end
  end

  on_linux do
    on_arm do
      url "https://github.com/oaslananka/boardreadyops/releases/download/v#{version}/boardreadyops-linux-arm64"
      sha256 "77315cf87f1a54ada352f00d705213d32d589912bcbeab738832c502f55293c0"
    end

    on_intel do
      url "https://github.com/oaslananka/boardreadyops/releases/download/v#{version}/boardreadyops-linux-x64"
      sha256 "ad500a3bb8c4b9db5071ff10d25c8e136498472d1e1a3ade4a05ded7fd1523fa"
    end
  end

  def install
    bin.install Dir["boardreadyops-*"].first => "boardreadyops"
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/boardreadyops --version")
  end
end
