class Boardreadyops < Formula
  desc "CI preflight for production-ready PCBs"
  homepage "https://github.com/oaslananka/boardreadyops"
  version "1.78.0"
  license "AGPL-3.0-only"

  # Release v1.78.0 checksums from SHA256SUMS, matched to published asset digests.
  # Regenerate with: gh release download v#{version} && sha256sum boardreadyops-* > SHA256SUMS
  on_macos do
    on_arm do
      url "https://github.com/oaslananka/boardreadyops/releases/download/v#{version}/boardreadyops-macos-arm64"
      sha256 "72915de9c133b15d7bd779a7477f80249a17255bcb92c957bdfc602736062349"
    end

    on_intel do
      url "https://github.com/oaslananka/boardreadyops/releases/download/v#{version}/boardreadyops-macos-x64"
      sha256 "57cf3f517ec05e8aab0ff82579975087e470647fd625d65bf2f46c49daf83cd9"
    end
  end

  on_linux do
    on_arm do
      url "https://github.com/oaslananka/boardreadyops/releases/download/v#{version}/boardreadyops-linux-arm64"
      sha256 "1c07fc4346f85f0a536ff3fef18cc598c21855a5ee7d8c1e36800402a0bce89c"
    end

    on_intel do
      url "https://github.com/oaslananka/boardreadyops/releases/download/v#{version}/boardreadyops-linux-x64"
      sha256 "4fd7b0eae5cd0e36cc60674e3a2983d05e1b6dba9e96d032ae43880e92663c95"
    end
  end

  def install
    bin.install Dir["boardreadyops-*"].first => "boardreadyops"
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/boardreadyops --version")
  end
end
