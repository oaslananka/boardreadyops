# Release Channel Verification

This page records clean-consumer verification evidence for the public
BoardReadyOps consumption channels. The current contract is version-derived and
kept synchronized by `release:readme`; timestamped verification snapshots are
immutable evidence and are not rewritten by release bumps.

> **Source candidate:** `boardreadyops@1.79.1` (`v1.79.1`) is prepared
> in this repository revision, **not necessarily published**. Check
> [npm](https://www.npmjs.com/package/boardreadyops) and
> [GitHub Releases](https://github.com/oaslananka/boardreadyops/releases)
> for the latest actual release. Verify the full release tag, checksums, SBOM,
> and GHCR image aliases independently before recording public acceptance.

## Current Release Contract

| Surface | Current contract |
| --- | --- |
| Prepared source candidate | `v1.79.1` (not publication evidence) |
| Public release | Check [GitHub Releases](https://github.com/oaslananka/boardreadyops/releases) |
| npm package | Check the registry's actual `latest` dist-tag |
| Binary assets | Confirm platform binaries, `SHA256SUMS`, and `sbom.cyclonedx.json` on the published tag |
| Root Action | Pin a reviewed release commit SHA; historical Git tags such as `v1` are immutable |
| Container Action | Pin the same reviewed release commit SHA and verify image digest |
| Container aliases | Confirm actual published `v1`/`latest` digests independently |
| Homebrew formula | `Formula/boardreadyops.rb` is independently versioned; check the formula's tag and checksums before use |

Run the deterministic repository freshness check on every change:

```bash
corepack pnpm run verify:public-surface
```

For a live public-channel audit **after publication**, run:

```bash
BOARDREADY_VERIFY_PUBLIC_CHANNELS=1 corepack pnpm run verify:release-channels
```

## Verified Public Snapshot — v1.79.1 (2026-12-25)

| Field | Verified value |
| --- | --- |
| Release tag and recommended root/container Action commit | `bd8745a0d873baf0830930178cf948c205f9edd3` |
| npm version and latest dist-tag | `1.79.1` |
| npm tarball integrity | `sha512-efMBFLxpLX5oaKxbk4myVt8ewbMUCKGtcYsuxalntN1ZCZRCESCaFlE+s/ec4FK+APgil2FBzAW1Hg4oVCpfCw==` |
| GitHub Release | [v1.79.1](https://github.com/oaslananka/boardreadyops/releases/tag/v1.79.1), stable, with binaries and the KiCad plugin package |
| Live channel verifier | All checks passed on the synchronized checkout |
| Check machine image | Still `board-runner:1.78.2`; the 1.79.1 image has not been published |

## Verified Public Snapshot — v1.78.2 (2026-12-24)

| Field | Verified value |
| --- | --- |
| Release tag and recommended root/container Action commit | `e0da107d7f9b5d3123004658f98e8b16fe568262` |
| npm version and latest dist-tag | `1.78.2` |
| npm tarball integrity | `sha512-bXFAiqwv1Bwxf9Wbz2ag/R9xEcf5Aal6UnTGfqxCX89l33SngTJlE1mQge/329MNmdaIgiHPum5sQQ3ZI5hAJg==` |
| GitHub Release | [v1.78.2](https://github.com/oaslananka/boardreadyops/releases/tag/v1.78.2), stable, with binaries and the KiCad plugin package |
| Live channel verifier | All checks passed on the synchronized checkout |

## Verified Public Snapshot — v1.78.1 (2026-12-24)

| Field | Verified value |
| --- | --- |
| Release tag and recommended root/container Action commit | `9c045164b3b7552b0e79d57556e570c73be2d1fd` |
| npm version and latest dist-tag | `1.78.1` |
| npm tarball integrity | `sha512-kKTexyjaMHGUGjkC3XiXfiL1o7SS+nwsGIV/VjiW3Nvl4BLz2226ge6sGhq/IdQurRbl91n8E2BjKvejGq/bgw==` |
| GitHub Release | [v1.78.1](https://github.com/oaslananka/boardreadyops/releases/tag/v1.78.1), stable, with binaries and the KiCad plugin package |
| Live channel verifier | All checks passed on the synchronized checkout |

## Verified Public Snapshot — v1.78.0 (2026-12-24)

| Field | Verified value |
| --- | --- |
| Release tag and recommended root/container Action commit | `3f86363afe552c90c791beef0318a5d9999f2362` |
| npm version and latest dist-tag | `1.78.0` |
| npm tarball integrity | `sha512-/WvBAEG2VF+rqVz+yDUrVjcR0HdUKSyjK+y1mOv/v91m8edhfo70KKJG4IetaemIKbcoj3r3PbXMn6pIXXYfGw==` |
| GitHub Release | [v1.78.0](https://github.com/oaslananka/boardreadyops/releases/tag/v1.78.0), stable, with binaries and the KiCad plugin package |
| Live channel verifier | All checks passed on the synchronized checkout |

## Verified Public Snapshot — v1.77.0 (2026-12-24)

| Field | Verified value |
| --- | --- |
| Release tag and recommended root/container Action commit | `0f2f8fcc8d494260692569cba11620537f3953fa` |
| npm version and latest dist-tag | `1.77.0` |
| npm tarball integrity | `sha512-BL4L1qvHGO1r+aEmqdBHPM21Ni/thOdJrQYH/+WwvgcKiXyEMQESrlUyZJDghdDOkNtDDh++kHdepyLX8x+nCA==` |
| GitHub Release | [v1.77.0](https://github.com/oaslananka/boardreadyops/releases/tag/v1.77.0), stable, with binaries and the KiCad plugin package |
| Live channel verifier | All checks passed on the synchronized checkout |

## Verified Public Snapshot — v1.76.1 (2026-12-24)

| Field | Verified value |
| --- | --- |
| Release tag and recommended root/container Action commit | `83105e4f01a22c415b5d5003f51265de255c89de` |
| npm version and latest dist-tag | `1.76.1` |
| npm tarball integrity | `sha512-Duiu5dL1rq7cjImroZlwoUaVUZgWzJMCbAGg0T6EnVszWz/qADO0FHEusZ7bN8X0d+73XvSg4X0a3pfTkpyAeg==` |
| GitHub Release | [v1.76.1](https://github.com/oaslananka/boardreadyops/releases/tag/v1.76.1), stable, with binaries and the KiCad plugin package |
| Live channel verifier | All checks passed on the synchronized checkout |

## Verified Public Snapshot — v1.75.0 (2026-12-02)

The published release tag, npm tarball, asset digests and anonymous GHCR
manifests were verified against the reviewed release commit.

| Field | Verified value |
| --- | --- |
| Release tag and recommended root/container Action commit | `6ceccacf906676c221f80b75080667b918189795` |
| npm version and latest dist-tag | `1.75.0` |
| npm tarball integrity | `sha512-dykfwQnlC3c65FmCC69hjhJrCNfNAB6Ex4Up2qtaIJNgGX0tcK3XsBp6CWq0DcVxt0BryY5ujEuDiuZYUJlKsQ==` |
| npm provenance | Publish and SLSA v1 subject digests match the tarball; SLSA source and workflow invocation match the release |
| GitHub Release | [v1.75.0](https://github.com/oaslananka/boardreadyops/releases/tag/v1.75.0), published 2026-12-02, stable |
| Binary assets | All five SHA256SUMS entries match GitHub asset digests |
| Checksum and SBOM downloads | Both downloaded SHA256 digests match asset digests; 1,171 SBOM components |
| GHCR `v1.75.0`, `v1`, `latest` | `sha256:08b9637b1cb3f7862cb160df1930debf20dea9c7df4347a6734aff126ace1cb9` |
| GHCR linux/amd64 manifest | `sha256:5c390758746b7bdbfa797b5f4929a48baa489b8929a85d90d9ca3b57400ebba4` |
| GHCR linux/arm64 manifest | `sha256:439ec73db57a9c208b5239fb5d71fafee7645521e1b00fdd6d71bc01af35062f` |
| Homebrew formula | Four platform checksums match the published SHA256SUMS |
| Live channel verifier | All 24 checks passed on the synchronized checkout |

[Publish Release](https://github.com/oaslananka/boardreadyops/actions/runs/46915863628),
[npm](https://github.com/oaslananka/boardreadyops/actions/runs/46915932573),
[binaries](https://github.com/oaslananka/boardreadyops/actions/runs/46915924038),
[provenance](https://github.com/oaslananka/boardreadyops/actions/runs/46915926184)
and [container publication](https://github.com/oaslananka/boardreadyops/actions/runs/46915924094)
all succeeded. Both architecture smoke tests, the image signing step, the
published image scan, and container SBOM generation passed. The downloaded npm
tarball passed integrity verification and its bundled CLI returned version
1.75.0. The anonymous image index bytes matched the registry digest for all
three aliases. The release API reported `immutable=false`; the version tag
is separately protected by the repository's release-tag ruleset. This snapshot
does not claim independent Homebrew installation, full npm installation,
execution of every binary, or independent cryptographic signature verification.

## Verified Public Snapshot — v1.74.4 (2026-12-02)

The published release tag, npm tarball, asset digests and anonymous GHCR
manifests were verified against the security patch release.

| Field | Verified value |
| --- | --- |
| Release tag and recommended root/container Action commit | `774b7c042b20bf24dd413fd9bc9e5ca376e78823` |
| npm version and latest dist-tag | `1.74.4` |
| npm tarball integrity | `sha512-zUOjHfsd+QMm2rDK4hIK7FPGR9kp7k5MEFFnImdtOMlf15ovf3xrrQBXajbFhPitMAkgSPmyP71UFdTLiPMNVA==` |
| npm provenance | Publish and SLSA v1 subject digests match the tarball; SLSA source and workflow invocation match the release |
| GitHub Release | [v1.74.4](https://github.com/oaslananka/boardreadyops/releases/tag/v1.74.4), published 2026-12-02, stable |
| Binary assets | All five SHA256SUMS entries match GitHub asset digests |
| Checksum and SBOM downloads | Both downloaded SHA256 digests match asset digests; CycloneDX 1.6, 1,171 components |
| GHCR `v1.74.4`, `v1`, `latest` | `sha256:e21506809604e1d5e62f295d730de6a3bc8755e4b9e954e481c78bd14a490682` |
| GHCR linux/amd64 manifest | `sha256:3982533c0270d53268a2a6e4fc48b032f5bba6fbbdd1e05c7efca99b687e147f` |
| GHCR linux/arm64 manifest | `sha256:99e22c09609dd3479003adc8a91279d42c10f56e35f8d53fb3e9ea20d2cf1f1d` |
| Homebrew formula | Four platform checksums match the published SHA256SUMS |
| Live channel verifier | All 24 checks passed on the synchronized checkout |

Publication workflows: [npm](https://github.com/oaslananka/boardreadyops/actions/runs/46795296885),
[binaries](https://github.com/oaslananka/boardreadyops/actions/runs/46795294238),
[provenance](https://github.com/oaslananka/boardreadyops/actions/runs/46795292909)
succeeded for the release commit. The [container workflow](https://github.com/oaslananka/boardreadyops/actions/runs/46795294378)
completed successfully, including both architecture smoke tests, the published
image scan, and the CycloneDX image SBOM artifact.
The downloaded npm tarball passed integrity verification, and its bundled CLI
returned version 1.74.4 and help. The anonymous image index bytes matched the
registry digest for all three aliases. This snapshot does not claim independent
Homebrew installation, full npm installation, execution of every binary, or
independent cryptographic validation of the provenance signatures.

## Verified Public Snapshot — v1.74.3 (2026-11-30)

The release tag, registry metadata, asset digests and anonymous container
manifests were checked after the publication workflows succeeded.

| Field | Verified value |
| --- | --- |
| Release tag and recommended root/container Action commit | `a293c6f28b7943a9e95f818c9d03e740b23775e5` |
| npm version and latest dist-tag | `1.74.3` |
| npm tarball integrity | `sha512-CzUzRurwieb2+O5YovtaaJvEdLRvzC6ObOM14VWRbJnMsN9Im9QO5Ru1EsfNMPJjK3veF4qJNezUGNQN8gX5NQ==` |
| npm provenance | Publish and SLSA v1 payloads match the tarball digest; SLSA source commit and workflow match the release |
| GitHub Release | [v1.74.3](https://github.com/oaslananka/boardreadyops/releases/tag/v1.74.3), published 2026-11-30, stable |
| Binary assets | All five SHA256SUMS entries match GitHub asset digests |
| Checksum and SBOM downloads | Both downloaded SHA256 digests match asset digests; CycloneDX, 1,190 components |
| GHCR `v1.74.3`, `v1`, `latest` | `sha256:84032ca97bdca8df086c742ae583dcb852b8bcfa1792a80b9ff7ac7f0882127a` |
| GHCR linux/amd64 manifest | `sha256:c7cb01dcb41575c2c69d48b9f7ba67d36c5adecbd4540fcc0e2b6ee6d30992c7` |
| GHCR linux/arm64 manifest | `sha256:e5cd1c410501c1a3f8a0715ae0a1e5d1ee8c9ddc130bfaab52af7d96ea9082f5` |

Publication workflows: [npm](https://github.com/oaslananka/boardreadyops/actions/runs/46482503396),
[binaries](https://github.com/oaslananka/boardreadyops/actions/runs/46482497022),
[container](https://github.com/oaslananka/boardreadyops/actions/runs/46482497023),
and [provenance](https://github.com/oaslananka/boardreadyops/actions/runs/46482498803)
all succeeded for the release commit. The downloaded npm tarball SHA512 matched
the registry. The bundled CLI returned version 1.74.3 and runner help on Node
24.22.2. Both container architectures passed smoke tests with KiCad 10 and
Node 24.22.1. This does not claim independent Homebrew installation, full npm
installation, execution of every binary, or independent cryptographic
validation of the provenance statement.

## Verified Public Snapshot — v1.74.2 (2026-11-30)

The release tag, registry metadata, asset digests and anonymous container
manifests were independently checked after the publication workflows succeeded.

| Field | Verified value |
| --- | --- |
| Release tag and recommended root/container Action commit | `3005b5b945027d694f886b3ae22917a164dce779` |
| npm version and latest dist-tag | `1.74.2` |
| npm tarball integrity | `sha512-ja14UBR7VhuqGqKQoJiu3xWiT1E2CEGyzSUjDipdp+8ipb92S7r3lhtL9Mq6V1nlr8Dl6AJAXyhbtbA5Y93P4A==` |
| npm provenance | Publish and SLSA v1 predicates present; source commit and workflow invocation match the release |
| GitHub Release | [v1.74.2](https://github.com/oaslananka/boardreadyops/releases/tag/v1.74.2), published 2026-11-30, stable |
| Binary assets | All five SHA256SUMS entries match GitHub asset digests |
| Checksum and SBOM downloads | Both downloaded SHA256 digests match asset digests; CycloneDX 1.6, 1,190 components |
| GHCR `v1.74.2`, `v1`, `latest` | `sha256:0465f3071b382d19afd0ad33fdf7cb8d52fa73c76734139f3281cf080c1d4075` |
| GHCR linux/amd64 manifest | `sha256:671b8c0c8c634a9996a18285444279fce46212a0bf9f1f23207f4b6ba284cd1b` |
| GHCR linux/arm64 manifest | `sha256:aa86d2555cd702d3fbe6184c007cd564105600e31872cd761b4a06818400e402` |

Publication workflows: [npm](https://github.com/oaslananka/boardreadyops/actions/runs/46453060721),
[binaries](https://github.com/oaslananka/boardreadyops/actions/runs/46453053301),
[container](https://github.com/oaslananka/boardreadyops/actions/runs/46453053289),
and [provenance](https://github.com/oaslananka/boardreadyops/actions/runs/46453054576)
all succeeded for the release commit. The npm tarball SHA512 matched the
registry on two independent downloads. The bundled CLI returned version
1.74.2 and help on Node 24.22.2 outside a repository. Both container
architectures passed smoke tests with KiCad 10 and Node 24.22.1.
This snapshot does not claim an independent Homebrew installation, full npm
installation, independent execution of every binary, or independent
cryptographic validation of the provenance statement.

## Verified Public Snapshot — v1.74.1 (2026-11-29)

The release tag, registry metadata, asset digests and anonymous container
manifests were independently checked after the publication workflows succeeded.

| Field | Verified value |
| --- | --- |
| Release tag and recommended root/container Action commit | `f605abd6cd274a1134f754811448c2e512a1157a` |
| npm version and latest dist-tag | `1.74.1` |
| npm engines | `^24.0.0` |
| npm tarball integrity | `sha512-4yl3bkFj570/9rFqTOQExHwruhtqVQWIftlC8o9djAklDM4GykHLU3/0HKnjK+DY4FiNk2g7pitVD25fxTGt9A==` |
| npm provenance | Publish and SLSA v1 predicates present; [Sigstore entry 4178667464](https://search.sigstore.dev/?logIndex=4178667464) |
| GitHub Release | [v1.74.1](https://github.com/oaslananka/boardreadyops/releases/tag/v1.74.1), published 2026-11-29, stable |
| Binary assets | All five SHA256SUMS entries match GitHub asset digests |
| Checksum and SBOM downloads | Both downloaded SHA256 digests match asset digests; CycloneDX 1.6, 1,190 components |
| GHCR `v1.74.1`, `v1`, `latest` | `sha256:db5ec87c3cf86c09bfdfaf5a35ef17f8cc697840a4322c8d6a2cb267f78628cb` |
| GHCR linux/amd64 manifest | `sha256:553c62d208511c0c0b2a8aa71f042411a393891ce169ce5c67eb367cd04de3fa` |
| GHCR linux/arm64 manifest | `sha256:fb098d9581172a420e56abdd786359797d165124642b95fc33b19461f1266137` |

Publication workflows: [npm](https://github.com/oaslananka/boardreadyops/actions/runs/46268336934),
[binaries](https://github.com/oaslananka/boardreadyops/actions/runs/46268333874),
[container](https://github.com/oaslananka/boardreadyops/actions/runs/46268333989),
and [provenance](https://github.com/oaslananka/boardreadyops/actions/runs/46268333945)
all succeeded for the release commit. The npm tarball SHA512 matched the
registry on two independent downloads. The bundled CLI returned version
1.74.1 and help on Node 24.18.0 outside a repository. Both container
architectures passed smoke tests with KiCad 10 and Node 24.22.1.
This snapshot does not claim an independent Homebrew installation, full npm
installation, independent execution of every binary, or independent
cryptographic validation of the provenance statement.

## Verified Public Snapshot ? v1.74.0 (2026-11-29)

The following evidence was collected from the public release and registries
after publication. The documentation and formula below were synchronized
against the immutable release, not a moving branch.

| Field | Verified value |
| --- | --- |
| Release tag and recommended root/container Action commit | `84381a9b15c8f460d76c5bdcd1b6d4b1392f3497` |
| npm version and latest dist-tag | `1.74.0` |
| npm engines | `^24.0.0` |
| npm tarball integrity | `sha512-I5FuPZaQyQQ8gOVLWumafKG2QMtec27kLqSGp6o4CTx1hyoMCQBzdcqBfFQw7hzm1AkVdNC0wFUqyjnobkRPUQ==` |
| npm publish and SLSA provenance | Both attestation predicates returned by the registry |
| GitHub Release | [v1.74.0](https://github.com/oaslananka/boardreadyops/releases/tag/v1.74.0), published 2026-11-29, stable |
| Binary assets | Five platform binaries; all five SHA256SUMS entries match GitHub asset digests |
| Checksum and SBOM downloads | Both downloaded SHA256 digests match GitHub asset digests; CycloneDX 1.6, 1,190 components |
| GHCR `v1.74.0`, `v1`, `latest` | `sha256:c43783f10879c0213c48ea19629ab3e71a5bfcc4f312c5daf67f49f301a8d34a` |
| GHCR linux/amd64 manifest | `sha256:74eda895fe20705838d02f742d03bcfc85a551e4f66b6fbe8a2781db35bc2892` |
| GHCR linux/arm64 manifest | `sha256:2265e34e75ea26cbfe6d9e17c6121e370ccf86dc33fcb2b1d037da0bc49bbc79` |
| Homebrew formula | Four platform checksums match the published SHA256SUMS |
| Live channel verifier | 23 checks passed on the synchronized checkout |

Publication workflows: [npm](https://github.com/oaslananka/boardreadyops/actions/runs/46215988959),
[binaries](https://github.com/oaslananka/boardreadyops/actions/runs/46215985545),
[container](https://github.com/oaslananka/boardreadyops/actions/runs/46215985518),
and [provenance](https://github.com/oaslananka/boardreadyops/actions/runs/46215985554)
all succeeded for the release commit. The npm tarball was independently
downloaded and its SHA512 integrity verified. Binary workflow smoke tests
passed for all five platforms and container smoke tests passed for both
architectures. This snapshot does not claim a separate local Homebrew
installation or independent execution of every downloaded binary.

## Verified Public Snapshot — v1.30.1 (2026-08-07)

The following evidence was re-read from the public channels on 2026-08-07. It
is intentionally a timestamped snapshot rather than a mutable source of truth.

| Field | Verified value |
| --- | --- |
| Release tag commit | `884f5fa31f8fd701693c533747c69eb7d13f5464` |
| Floating `v1` tag commit | `884f5fa31f8fd701693c533747c69eb7d13f5464` |
| Recommended immutable root/container Action pin | `884f5fa31f8fd701693c533747c69eb7d13f5464` (`v1.30.1`) |
| npm integrity | `sha512-e3jI4/cdXC30v8LlKYy0VCCU3Uu0DNLpnvL1k4lIaBfRiYMzbsIGjUviU/jihTQb8KTocEDJJvptwrkrA3UPPA==` |
| npm shasum | `2ae9023901c2ca41ad08771e14a4fb361b1db8d1` |
| npm engines | `^22.14.0 || ^24.0.0` |
| GitHub Release | Published 2026-08-05; non-draft and non-prerelease |
| Release assets | Seven expected assets are present |
| `SHA256SUMS` digest | `sha256:90be0ca72010506a3b895db251130ff0708eed120fb2f6a969a55018ebae1ee8` |
| `sbom.cyclonedx.json` digest | `sha256:4850654f935fccfed965ef47f4b0d66433e5be69d5b0f682542d4011bee834ea` |
| Anonymous GHCR index | `sha256:4df163600bd03126f072a5870db33f72db9991bf932fe275b5858e54f73fc650` |
| GHCR linux/amd64 manifest | `sha256:7e3bdc889fb0a0e9555b88c0271eabd7eb7a9b28999a9d003dc1f253e5d03242` |
| GHCR linux/arm64 manifest | `sha256:6f750af4eafb6ec92d50f3990bb1f4d6e96cd33a6c627aa4654e57e649ab8483` |

### v1.30.1 Verification Matrix

| Channel | Result | Evidence |
| --- | --- | --- |
| npm metadata | Pass | Registry version and `latest` both resolve to `1.30.1`; the published engines match the repository contract. |
| npm clean consumer | Pass | `npm exec --package=boardreadyops@1.30.1 -- boardreadyops --version` returned `1.30.1` from a temporary non-repository directory. |
| GitHub Release | Pass | `v1.30.1` targets the verified release commit and exposes exactly seven expected assets with SHA-256 digests. |
| Linux x64 binary | Pass | The downloaded asset matched its `SHA256SUMS` entry and `--version` returned `1.30.1`. |
| Action pin | Pass | The `v1.30.1` release commit is Verified and the current `action.yml`, container Action metadata, and Action input contract have not changed since that release. |
| GHCR aliases | Pass | Anonymous `docker buildx imagetools inspect` resolved `v1.30.1`, `v1`, and `latest` to the same OCI index with linux/amd64 and linux/arm64 manifests. |
| Homebrew formula | Pass for repository formula | Version and four macOS/Linux checksums match the `v1.30.1` release. External tap publication was not asserted. |

### v1.30.1 Release Artifact List

| Artifact | SHA-256 |
| --- | --- |
| `boardreadyops-linux-x64` | `c1515abbdafab8e46e63feb65e3c9899babf51e256a4e8ed128046539bd1b520` |
| `boardreadyops-linux-arm64` | `a546c1a4339b32f26000c916471fb8f5dfc007c47ff4c88116a28356f213eca8` |
| `boardreadyops-macos-x64` | `411b083dd6c2ab675404cdd8e5f62d1c1371b4b3e5825c8409ed0464514c4034` |
| `boardreadyops-macos-arm64` | `6f9d1d9f3cc04c4380f7ccfb8ccecd58bf9ea8c4b473f2b78b39308ef9c1ba7f` |
| `boardreadyops-win-x64.exe` | `36ec06910e51b4b0557eedb14740b470327523ec3614fd8f55f4a60d9744d61b` |
| `SHA256SUMS` | `90be0ca72010506a3b895db251130ff0708eed120fb2f6a969a55018ebae1ee8` |
| `sbom.cyclonedx.json` | `4850654f935fccfed965ef47f4b0d66433e5be69d5b0f682542d4011bee834ea` |

## Historical Audit Target

| Field | Value |
| --- | --- |
| Audit date | 2026-05-28 |
| Public release | `v1.1.0` |
| Release URL | <https://github.com/oaslananka/boardreadyops/releases/tag/v1.1.0> |
| Release tag commit | `41856e44bb2fc5def47a71072eccdad307301fc4` |
| npm package | `boardreadyops@1.1.0` |
| npm tarball | `https://registry.npmjs.org/boardreadyops/-/boardreadyops-1.1.0.tgz` |
| npm integrity | `sha512-fN0zRcKP1/fqW0/wYknBr+nh5HhZ7udpcfZoSqyNuRvinCdmvbQO9kOz/yG4KrqeHSzXuk0iMT5Fuw/YtchngQ==` |
| npm shasum | `c358e9cc8dd4cb5d63e466d1602cd901ad62d24b` |
| npm engines for public package | `^22.0.0 || ^24.0.0` |
| GHCR image index | `ghcr.io/oaslananka/boardreadyops-full:v1.1.0@sha256:5258e7de0e25382894c70164e990820f78a7fdfce92453932e2f75d51728934b` |
| Audit hosts | Windows 11 with Node.js `v24.18.0` and KiCad CLI `10.0.3`; Docker Linux probes with `node:22-bookworm-slim` and `node:24-bookworm-slim` |

## Pass/Fail Matrix

| Channel | Result | Evidence | Follow-up |
| --- | --- | --- | --- |
| npm metadata | Pass | `npm view boardreadyops@1.1.0` reports version `1.1.0`, `latest` dist-tag `1.1.0`, engines `^22.0.0 || ^24.0.0`, CLI bin `dist/cli/index.cjs`, and the integrity listed above. | None |
| npm clean install on Windows 11 | Pass | A temporary prefix install ran `boardreadyops --version`, `boardreadyops doctor --format json`, `boardreadyops schema config`, and `boardreadyops check . --fail-on never` from a separate consumer directory. JSON, SARIF, Markdown, HTML, and JUnit reports were generated. | None |
| npm clean install on Linux, Node 24 | Pass | `node:24-bookworm-slim` installed `boardreadyops@1.1.0`, reported Node `v24.18.0`, npm `11.13.0`, CLI version `1.1.0`, valid doctor JSON check groups, schema entries for `html` and `junit`, and all five report outputs. | None |
| npm clean install on Linux, Node 22 | Pass | `node:22-bookworm-slim` installed `boardreadyops@1.1.0`, reported Node `v22.22.3`, npm `10.9.8`, CLI version `1.1.0`, valid doctor JSON check groups, and all five report outputs. | None |
| npm tarball contents | Pass (historical) | `npm pack boardreadyops@1.1.0` produced `boardreadyops-1.1.0.tgz` with `dist/`, `schemas/`, `docs/`, `action.yml`, and `kicad-plugin/metadata.json`, plugin Python files, and icon resources. `kicad-plugin/` has since been retired (commit `68e21df`). | None |
| Public tag archive contents | Pass (historical) | `git ls-tree -r --name-only v1.1.0 -- kicad-plugin` lists `metadata.json`, `plugins/__init__.py`, `plugins/boardreadyops_plugin.py`, and `resources/icon.png`. `kicad-plugin/` has since been retired. | None |
| Public package parity with current docs | Pass | The public package accepts `boardreadyops doctor --format json`, accepts `report.html` and `report.junit.xml` in config, generates JSON, SARIF, Markdown, HTML, and JUnit reports. `kicad-plugin/` was included at `v1.1.0` and has since been retired from main. | None |
| GitHub Release binary asset list | Pass | `gh release view v1.1.0` lists Linux x64, Linux arm64, macOS x64, macOS arm64, Windows x64, `SHA256SUMS`, and `sbom.cyclonedx.json` assets. | [BOARD-63](https://linear.app/oaslananka/issue/BOARD-63/completion-follow-up-publish-binary-release-assets-and-homebrew) for installer OS matrix and Homebrew checksums. |
| GHCR full container image | Partial | Manual `container-build` run `26543611642` published `v1.1.0`, `v1`, and `latest` to the same OCI index digest `sha256:5258e7de0e25382894c70164e990820f78a7fdfce92453932e2f75d51728934b`; `docker buildx imagetools inspect` shows `linux/amd64` and `linux/arm64`; a runtime probe returned BoardReadyOps `1.1.0` and KiCad CLI `10.0.3`. | [BOARD-64](https://linear.app/oaslananka/issue/BOARD-64/completion-follow-up-make-ghcr-container-image-anonymously-pullable) for explicit anonymous logout validation and clean container Action workflow evidence. |
| Homebrew formula | Partial | `Formula/boardreadyops.rb` still contains fail-closed checksum placeholders. | [BOARD-63](https://linear.app/oaslananka/issue/BOARD-63/completion-follow-up-publish-binary-release-assets-and-homebrew) |
| KiCad PCM publication | Retired | The `kicad-plugin/` package was present in npm and the tag archive at `v1.1.0` but was removed from main in commit `68e21df`. The PCM plugin integration test and CLI profile have been retired. KiCad PCM distribution is no longer planned. | None |

## Tested Release Artifact List

| Artifact | Status |
| --- | --- |
| `boardreadyops@1.1.0` npm package | Present and clean-consumer tested on Windows 11 plus Linux Node 22 and 24 |
| `oaslananka/boardreadyops@41856e44bb2fc5def47a71072eccdad307301fc4` root action | Present in public tag archive |
| GitHub Release `v1.1.0` assets | Seven assets present: five binaries, `SHA256SUMS`, and `sbom.cyclonedx.json` |
| `boardreadyops-linux-x64` | Present, digest `sha256:d0d07dd0d34e1bf2f748449d7603345b9533068cb6730bf5a52cd432f1805e65` |
| `boardreadyops-linux-arm64` | Present, digest `sha256:664c52b4ab8a31e34a21b9e0fb5c5968a5ab0915826ee949286f462d281a09c1` |
| `boardreadyops-macos-x64` | Present, digest `sha256:1bd9e914f848ee0086c5cd3e2823117e28f5b3409a766ed0c6cfa7a736ffb2f0` |
| `boardreadyops-macos-arm64` | Present, digest `sha256:8b28c9d68d02390b8873b788efd0d94cd06c92a9dc956cff596de6b2fdc7ae85` |
| `boardreadyops-win-x64.exe` | Present, digest `sha256:e849be5213b1c1973c36d424a487a325b3e69e6744cff43e89c9120f3a6ce7fe` |
| `SHA256SUMS` | Present, digest `sha256:71657f4731259c30354f7d22fc841d03a321fc522020776a1c1ed9903a7129e0` |
| `sbom.cyclonedx.json` | Present, digest `sha256:c42813ec33eff55f0a267cdb38f8245ea51cd3f256acf53c56ea8e9ac4428eb9` |
| `ghcr.io/oaslananka/boardreadyops-full:v1.1.0` | Present, OCI index digest `sha256:5258e7de0e25382894c70164e990820f78a7fdfce92453932e2f75d51728934b` |
| `ghcr.io/oaslananka/boardreadyops-full:v1` | Present, same OCI index digest as `v1.1.0` |
| `ghcr.io/oaslananka/boardreadyops-full:latest` | Present, same OCI index digest as `v1.1.0` |
| `Formula/boardreadyops.rb` | Template only; checksum placeholders remain |
| `kicad-plugin/` public package artifact | Retired. Present at `v1.1.0`; removed from main in commit `68e21df`. |

## Terminal Transcript Summary

```text
$ npm view boardreadyops@1.1.0 version dist-tags engines bin dist.tarball dist.integrity --json
version: 1.1.0
dist-tags.latest: 1.1.0
engines.node: ^22.0.0 || ^24.0.0
bin.boardreadyops: dist/cli/index.cjs
integrity: sha512-fN0zRcKP1/fqW0/wYknBr+nh5HhZ7udpcfZoSqyNuRvinCdmvbQO9kOz/yG4KrqeHSzXuk0iMT5Fuw/YtchngQ==
```

```text
$ npm pack boardreadyops@1.1.0
filename: boardreadyops-1.1.0.tgz
shasum: c358e9cc8dd4cb5d63e466d1602cd901ad62d24b
total files: 106
included: package/dist/action/index.cjs, package/dist/cli/index.cjs,
package/schemas/config.schema.json, package/docs/release/channel-verification.md,
package/action.yml
```

```text
$ boardreadyops --version
1.1.0
$ boardreadyops doctor --format json
tool.version: 1.1.0
checks: runtime,kicad,adapters,repository,suppressions,action
$ boardreadyops check . --fail-on never
generated: findings.json, findings.sarif.json, report.md, report.html, report.junit.xml
```

```text
$ docker buildx imagetools inspect ghcr.io/oaslananka/boardreadyops-full:v1.1.0
Digest: sha256:5258e7de0e25382894c70164e990820f78a7fdfce92453932e2f75d51728934b
Platforms: linux/amd64, linux/arm64
$ docker run --rm --entrypoint boardreadyops ghcr.io/oaslananka/boardreadyops-full:v1.1.0 --version
1.1.0
$ docker run --rm --entrypoint kicad-cli ghcr.io/oaslananka/boardreadyops-full:v1.1.0 version
10.0.3
```

```text
$ gh run view 26543611642
workflow: container-build
conclusion: success
jobs: smoke (KiCad 9.0, Node 22.22.3), smoke (KiCad 10.0, Node 24.18.0), publish
artifact: boardreadyops-full-cyclonedx
```

## Completion Rule

The current public surface is considered synchronized only when the deterministic
`verify:public-surface` check passes and the live public-channel verifier confirms
that npm `latest`, the GitHub Release/tag, expected release assets and digests,
the reviewed immutable Action pin, and GHCR stable aliases agree. Timestamped
historical audits and verified snapshots remain unchanged for traceability.
