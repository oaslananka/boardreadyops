# Changelog

All notable changes to BoardReadyOps are recorded here.

## Unreleased

## [1.79.2](https://github.com/oaslananka/boardreadyops/compare/v1.79.1...v1.79.2) (2026-12-30)


### Bug Fixes

* check pinned images structurally instead of literal versions ([#1854](https://github.com/oaslananka/boardreadyops/issues/1854)) ([bb9b7de](https://github.com/oaslananka/boardreadyops/commit/bb9b7de3a37f46e7d3aaa04a1aec85b974ee34e2))
* **cloud:** fence undelivered superseded workflow dispatch ([#1857](https://github.com/oaslananka/boardreadyops/issues/1857)) ([1850762](https://github.com/oaslananka/boardreadyops/commit/1850762f642514bf091e866fefb591ecaf0f4333))
* **deps:** remediate tar and minimatch advisories ([#1856](https://github.com/oaslananka/boardreadyops/issues/1856)) ([360bb27](https://github.com/oaslananka/boardreadyops/commit/360bb27e80fd4c991b01da267b7187a45b6da11a))
* **deps:** review incompatible transitive major overrides ([#1859](https://github.com/oaslananka/boardreadyops/issues/1859)) ([565a772](https://github.com/oaslananka/boardreadyops/commit/565a772f3c3e21a34b0adc05c49cdb4312e40901))
* **deps:** update dependency stripe to v23 ([#1851](https://github.com/oaslananka/boardreadyops/issues/1851)) ([a6f16a4](https://github.com/oaslananka/boardreadyops/commit/a6f16a49ea3d73ac6354d7c858687af8b0d6c643))
* **web:** send the BOM the settings name to the browser check ([#1826](https://github.com/oaslananka/boardreadyops/issues/1826)) ([0c0b1db](https://github.com/oaslananka/boardreadyops/commit/0c0b1dbfdbf5e2e500f410979e1efedf76e392dc))

## [1.79.1](https://github.com/oaslananka/boardreadyops/compare/v1.79.0...v1.79.1) (2026-12-25)


### Bug Fixes

* publish no drawings by default and repair review and run screens ([#1822](https://github.com/oaslananka/boardreadyops/issues/1822)) ([3cd8fc4](https://github.com/oaslananka/boardreadyops/commit/3cd8fc47d065ad0e8a495e032dd752afe1f0f384))

## [1.79.0](https://github.com/oaslananka/boardreadyops/compare/v1.78.2...v1.79.0) (2026-12-25)


### Features

* **report:** compare with the board before, accept findings, show what was not checked ([#1820](https://github.com/oaslananka/boardreadyops/issues/1820)) ([b93dd96](https://github.com/oaslananka/boardreadyops/commit/b93dd96a36f37954ef4a125498f8c9debd573099))


### Bug Fixes

* **action:** say what to fix when the job fails ([b93dd96](https://github.com/oaslananka/boardreadyops/commit/b93dd96a36f37954ef4a125498f8c9debd573099))
* correct first-run problems in the CLI and the browser check ([#1819](https://github.com/oaslananka/boardreadyops/issues/1819)) ([1fa5093](https://github.com/oaslananka/boardreadyops/commit/1fa50938500bd36550b52cf2a0037ffdd56f88ce))
* **rules:** do not pass a check that could not look, and measure real copper ([b93dd96](https://github.com/oaslananka/boardreadyops/commit/b93dd96a36f37954ef4a125498f8c9debd573099))

## [1.78.2](https://github.com/oaslananka/boardreadyops/compare/v1.78.1...v1.78.2) (2026-12-24)


### Bug Fixes

* **report:** stop the sideways scroll and give a narrow preview room ([#1816](https://github.com/oaslananka/boardreadyops/issues/1816)) ([4f19f9f](https://github.com/oaslananka/boardreadyops/commit/4f19f9fcdf427f25c7f767efcd68e345e89265cb))
* **web:** count every blocking finding in the run verdict ([#1815](https://github.com/oaslananka/boardreadyops/issues/1815)) ([1177fb5](https://github.com/oaslananka/boardreadyops/commit/1177fb525e51e4043b98fdf07d19a5c1bcff49c1))
* **web:** do not encode an encoded address a second time in check summaries ([#1814](https://github.com/oaslananka/boardreadyops/issues/1814)) ([018ecbf](https://github.com/oaslananka/boardreadyops/commit/018ecbf16b22a6c0b2447001af66cbd9ec20b741))

## [1.78.1](https://github.com/oaslananka/boardreadyops/compare/v1.78.0...v1.78.1) (2026-12-24)


### Bug Fixes

* check boards that have no .kicad_pro file ([#1811](https://github.com/oaslananka/boardreadyops/issues/1811)) ([5d764f9](https://github.com/oaslananka/boardreadyops/commit/5d764f9efcd243b045ca380787e3c809a53a3c5b))
* **web:** name KiCad rules and give their fix steps in assistant answers ([#1808](https://github.com/oaslananka/boardreadyops/issues/1808)) ([fc8e4a0](https://github.com/oaslananka/boardreadyops/commit/fc8e4a00736f48b6604c99ff27b055d78216a3ba))
* **web:** say when an installed workflow is old and offer the update ([#1812](https://github.com/oaslananka/boardreadyops/issues/1812)) ([5ad89da](https://github.com/oaslananka/boardreadyops/commit/5ad89da9981efb8433092ee7b49c2ea2ed265862))

## [1.78.0](https://github.com/oaslananka/boardreadyops/compare/v1.77.0...v1.78.0) (2026-12-24)


### Features

* **action:** show the board in the pull request comment and write an order package ([#1802](https://github.com/oaslananka/boardreadyops/issues/1802)) ([ad944e1](https://github.com/oaslananka/boardreadyops/commit/ad944e1d364bd83547957e420b6dd64ad9f9d7ed))
* check a board from an AI assistant over MCP ([#1804](https://github.com/oaslananka/boardreadyops/issues/1804)) ([d4361e4](https://github.com/oaslananka/boardreadyops/commit/d4361e4b5a3a4897f5786bfcd2facf981a60169b))
* **cloud:** add an operator admin page with user blocking ([#1799](https://github.com/oaslananka/boardreadyops/issues/1799)) ([3a24253](https://github.com/oaslananka/boardreadyops/commit/3a242531f514992f7ddcfaa9578583f55d92235d))
* support Node.js 26 next to Node.js 24 ([#1801](https://github.com/oaslananka/boardreadyops/issues/1801)) ([998e52e](https://github.com/oaslananka/boardreadyops/commit/998e52e4eb6d4833bc55df45df3425cc7b209b30))
* **web:** check a board in the browser, from an upload or a connected repository ([#1803](https://github.com/oaslananka/boardreadyops/issues/1803)) ([aab89f9](https://github.com/oaslananka/boardreadyops/commit/aab89f9795a33715db49ca59b3c499c9be05d689))
* **web:** offer the browser check on a board that has no result yet ([#1806](https://github.com/oaslananka/boardreadyops/issues/1806)) ([fd1a119](https://github.com/oaslananka/boardreadyops/commit/fd1a119c95e71909a8711819c674e93d3b8408f3))
* **web:** show the real board report on a run and on the dashboard ([#1800](https://github.com/oaslananka/boardreadyops/issues/1800)) ([050e5b1](https://github.com/oaslananka/boardreadyops/commit/050e5b1479c5bc831c832e9f929aeb649a1f5d7c))


### Bug Fixes

* read the board edge that footprints bring ([#1805](https://github.com/oaslananka/boardreadyops/issues/1805)) ([48f46f3](https://github.com/oaslananka/boardreadyops/commit/48f46f328f506608012fb76270bce136e1c99f43))
* **web:** show the board on the first screen and refresh the demo report ([#1798](https://github.com/oaslananka/boardreadyops/issues/1798)) ([6e030f4](https://github.com/oaslananka/boardreadyops/commit/6e030f42cacfdc7c1882ce5c72b2033a88a9b20f))

## [1.77.0](https://github.com/oaslananka/boardreadyops/compare/v1.76.1...v1.77.0) (2026-12-24)


### Features

* **report:** show what matters first and link back to the tool ([#1794](https://github.com/oaslananka/boardreadyops/issues/1794)) ([207d37f](https://github.com/oaslananka/boardreadyops/commit/207d37f7fe6220d0a27a93238863186f8726c79e))
* **web:** lead the home page with the board report and three ways to start ([#1795](https://github.com/oaslananka/boardreadyops/issues/1795)) ([0db98cd](https://github.com/oaslananka/boardreadyops/commit/0db98cd82672a2fc6b92f8668b41729b024d1885))

## [1.76.1](https://github.com/oaslananka/boardreadyops/compare/v1.76.0...v1.76.1) (2026-12-23)


### Bug Fixes

* **build:** compile the binaries with the board report page ([#1791](https://github.com/oaslananka/boardreadyops/issues/1791)) ([27b834d](https://github.com/oaslananka/boardreadyops/commit/27b834d9f45a646b0f9aba2ddd46944cdf4d15c9))

## [1.76.0](https://github.com/oaslananka/boardreadyops/compare/v1.75.0...v1.76.0) (2026-12-23)


### Features

* **action:** say in the pull request what changed on the board ([#1784](https://github.com/oaslananka/boardreadyops/issues/1784)) ([793f103](https://github.com/oaslananka/boardreadyops/commit/793f1039676ff1ea8a3734bb9bef0172f837b225))
* **cli:** check a board and open the report with one command ([#1781](https://github.com/oaslananka/boardreadyops/issues/1781)) ([959b85a](https://github.com/oaslananka/boardreadyops/commit/959b85ad9bfb5f687ef58c95a68a90880e0b437e))
* **cli:** follow a project with a live report ([#1782](https://github.com/oaslananka/boardreadyops/issues/1782)) ([d4dfcb6](https://github.com/oaslananka/boardreadyops/commit/d4dfcb64e7982f436130e673e5e39982cd431d88))
* **cli:** write a checked fabrication order package with one command ([#1777](https://github.com/oaslananka/boardreadyops/issues/1777)) ([7d6ab0c](https://github.com/oaslananka/boardreadyops/commit/7d6ab0cf7e8c172acfe65bf3b888ec37da0c7c46))
* **core:** add first-run rule profile for zero-config runs ([#1778](https://github.com/oaslananka/boardreadyops/issues/1778)) ([d55db8b](https://github.com/oaslananka/boardreadyops/commit/d55db8b8b82ee5fb9a4733678b83f152915e5011))
* explain KiCad DRC and ERC findings with concrete fixes ([#1773](https://github.com/oaslananka/boardreadyops/issues/1773)) ([00180ad](https://github.com/oaslananka/boardreadyops/commit/00180adb07c76a58bc3e603d3f043134d72a2609))
* **kicad:** check the open board with a button in KiCad ([#1785](https://github.com/oaslananka/boardreadyops/issues/1785)) ([eec160f](https://github.com/oaslananka/boardreadyops/commit/eec160f25f5900049ce11f629c6ebda3fac469ba))
* **report:** show the findings on a drawing of the board ([#1779](https://github.com/oaslananka/boardreadyops/issues/1779)) ([d61383e](https://github.com/oaslananka/boardreadyops/commit/d61383eb659126abe26bd63011c66ae115f74d4b))
* support KiCad 11 footprint placement and archive export ([#1776](https://github.com/oaslananka/boardreadyops/issues/1776)) ([922e548](https://github.com/oaslananka/boardreadyops/commit/922e5482fa53c5397fb76c474e41cbba51957feb))


### Bug Fixes

* address KiCad board image analyzer and test findings ([#1774](https://github.com/oaslananka/boardreadyops/issues/1774)) ([7476d8c](https://github.com/oaslananka/boardreadyops/commit/7476d8cb687b4515b0ebff201888e3ba3868cedf))
* **ci:** align compatibility tests with reviewed Node baselines ([#1747](https://github.com/oaslananka/boardreadyops/issues/1747)) ([9273dc6](https://github.com/oaslananka/boardreadyops/commit/9273dc676be02b7228c21433a672001c40f958ef))
* **cloud:** minimize KiCad library diagnostic metadata and preserve finding identity ([#1690](https://github.com/oaslananka/boardreadyops/issues/1690)) ([5227d70](https://github.com/oaslananka/boardreadyops/commit/5227d70f6c3ada91d6231a613706d5cebfbd4dc1))
* **deps:** consolidate patched dependency floors ([#1708](https://github.com/oaslananka/boardreadyops/issues/1708)) ([fcc6658](https://github.com/oaslananka/boardreadyops/commit/fcc66580992b94b8ac0c74dcacd120c21e08c3ae))
* keep results and report rules that could not run ([#1772](https://github.com/oaslananka/boardreadyops/issues/1772)) ([63d7ed7](https://github.com/oaslananka/boardreadyops/commit/63d7ed70ba0072cfb055652ca86d8dbf49c9cc35))
* **kicad:** anchor KiCad findings to report item positions ([#1775](https://github.com/oaslananka/boardreadyops/issues/1775)) ([10be1eb](https://github.com/oaslananka/boardreadyops/commit/10be1eb6fa074e499c903bfd88dbdb98431a4538))
* **kicad:** do not block the order on violations excluded in KiCad ([#1787](https://github.com/oaslananka/boardreadyops/issues/1787)) ([f210777](https://github.com/oaslananka/boardreadyops/commit/f21077701e8746c16579fb269d07d7c3342a83bd))
* **kicad:** keep the folder of the user out of KiCad messages ([#1786](https://github.com/oaslananka/boardreadyops/issues/1786)) ([a87819e](https://github.com/oaslananka/boardreadyops/commit/a87819e9ed90ce05ee5501c06517ba81abf51e2f))
* **kicad:** parse KiCad DRC and ERC reports by structure and kind ([#1771](https://github.com/oaslananka/boardreadyops/issues/1771)) ([ff20d7c](https://github.com/oaslananka/boardreadyops/commit/ff20d7c6892b8b925852bf6bc52b110be28a0960))
* remove duplicate pull request lint workflow ([#1752](https://github.com/oaslananka/boardreadyops/issues/1752)) ([ae4e11b](https://github.com/oaslananka/boardreadyops/commit/ae4e11b6f5be4d6569a9bf2b71bae01f43456f25))
* **report:** allow only the report's own style sheet ([#1789](https://github.com/oaslananka/boardreadyops/issues/1789)) ([6745a25](https://github.com/oaslananka/boardreadyops/commit/6745a25a091b4c445252e05a0fbf0a66140b3ea5))
* update hono, es-toolkit, mysql2 to patched versions ([#1770](https://github.com/oaslananka/boardreadyops/issues/1770)) ([2494986](https://github.com/oaslananka/boardreadyops/commit/2494986002185e27560bcfc6f544ec8b437d57fb))


### Performance

* check a board up to five times faster ([#1780](https://github.com/oaslananka/boardreadyops/issues/1780)) ([80787d7](https://github.com/oaslananka/boardreadyops/commit/80787d7aac437a66581d88204449ec9444366bf9))

## [1.75.0](https://github.com/oaslananka/boardreadyops/compare/v1.74.4...v1.75.0) (2026-12-02)


### Features

* **review:** add human-controlled AI explanation workflow ([#1683](https://github.com/oaslananka/boardreadyops/issues/1683)) ([ac375bd](https://github.com/oaslananka/boardreadyops/commit/ac375bd149f54fbd7393712380f646ff221445bb))


### Bug Fixes

* **evidence:** correct offline review verification guidance ([#1686](https://github.com/oaslananka/boardreadyops/issues/1686)) ([8d48a64](https://github.com/oaslananka/boardreadyops/commit/8d48a648ce4dee1f242d7aafbe5d8dc78a3e29b5))
* **evidence:** verify exact review artifact paths and integrity ([#1687](https://github.com/oaslananka/boardreadyops/issues/1687)) ([5bb10bc](https://github.com/oaslananka/boardreadyops/commit/5bb10bcc6445c16c8ae3c80f85c205f78c953561))
* **review:** focus triage on open blockers and safe keyboard navigation ([#1685](https://github.com/oaslananka/boardreadyops/issues/1685)) ([0a98c14](https://github.com/oaslananka/boardreadyops/commit/0a98c144c43762ef5152eb500a472f8f03de393f))

## [1.74.4](https://github.com/oaslananka/boardreadyops/compare/v1.74.3...v1.74.4) (2026-12-02)


### Bug Fixes

* **deps:** patch XML parser advisory ([#1680](https://github.com/oaslananka/boardreadyops/issues/1680)) ([078270b](https://github.com/oaslananka/boardreadyops/commit/078270bee1ce9b970f8954dae013456fe7b0ae7f))
* **deps:** resolve December security advisories ([#1679](https://github.com/oaslananka/boardreadyops/issues/1679)) ([0b9f118](https://github.com/oaslananka/boardreadyops/commit/0b9f118c3cf89f20c85e77ed4a23cfc98e9654c5))

## [1.74.3](https://github.com/oaslananka/boardreadyops/compare/v1.74.2...v1.74.3) (2026-11-30)


### Bug Fixes

* **cli:** stop runner work at closed lease boundaries ([#1672](https://github.com/oaslananka/boardreadyops/issues/1672)) ([3cc4a0c](https://github.com/oaslananka/boardreadyops/commit/3cc4a0cc27c65cc0f5d5208417414680194fd63d))

## [1.74.2](https://github.com/oaslananka/boardreadyops/compare/v1.74.1...v1.74.2) (2026-11-30)


### Bug Fixes

* **bom:** resolve project-scoped hierarchical schematic instances ([#1669](https://github.com/oaslananka/boardreadyops/issues/1669)) ([583482f](https://github.com/oaslananka/boardreadyops/commit/583482f3fd0ddb761942688884f74b75133e6bfe))
* **web:** distinguish empty board BOM snapshots from missing source components ([#1668](https://github.com/oaslananka/boardreadyops/issues/1668)) ([8bc5a13](https://github.com/oaslananka/boardreadyops/commit/8bc5a134673d210c9f69e53a18d4e9323e79834c))
* **web:** preserve repository scope in evidence handoffs ([#1662](https://github.com/oaslananka/boardreadyops/issues/1662)) ([340f93e](https://github.com/oaslananka/boardreadyops/commit/340f93ed73158bf501247140025273916f963c7c))
* **web:** retain repository scope in delivery evidence links ([#1663](https://github.com/oaslananka/boardreadyops/issues/1663)) ([d5ac083](https://github.com/oaslananka/boardreadyops/commit/d5ac0834afd40498b236c509d4e003b2633a64e9))
* **web:** retain repository scope in review registry navigation ([#1664](https://github.com/oaslananka/boardreadyops/issues/1664)) ([81f0746](https://github.com/oaslananka/boardreadyops/commit/81f07467d18bd591137d96fc4ede8c693a133bb0))
* **web:** retain repository scope on review detail return ([#1666](https://github.com/oaslananka/boardreadyops/issues/1666)) ([5cfa91d](https://github.com/oaslananka/boardreadyops/commit/5cfa91d75da36bca8b5d8eb387a440d214dd9951))
* **web:** retain review scope in header sign-in ([#1665](https://github.com/oaslananka/boardreadyops/issues/1665)) ([5b74d5d](https://github.com/oaslananka/boardreadyops/commit/5b74d5db536e96b63c1d061ea371c84cd3dfb548))
* **web:** scope verified setup run history to selected repository ([#1667](https://github.com/oaslananka/boardreadyops/issues/1667)) ([0f0fcc8](https://github.com/oaslananka/boardreadyops/commit/0f0fcc80f0f8cc233ab42a13ad6ce9cae826bb1d))

## [1.74.1](https://github.com/oaslananka/boardreadyops/compare/v1.74.0...v1.74.1) (2026-11-29)


### Bug Fixes

* **cloud:** describe existing setup updates accurately ([#1652](https://github.com/oaslananka/boardreadyops/issues/1652)) ([6b73367](https://github.com/oaslananka/boardreadyops/commit/6b73367c15b4dbc64a5ee207e1939653bfd77f73))
* **cloud:** use published v1.74.0 for readiness workflows ([#1651](https://github.com/oaslananka/boardreadyops/issues/1651)) ([ee8f7f4](https://github.com/oaslananka/boardreadyops/commit/ee8f7f4637494930e22c28452b7bd5d81b3e339d))
* **privacy:** scope Review policy details to authorized installation ([#1654](https://github.com/oaslananka/boardreadyops/issues/1654)) ([726c407](https://github.com/oaslananka/boardreadyops/commit/726c4074a54e64a961e87f4f2fbfc9eb1553e6eb))
* **web:** distinguish missing hardware comparison evidence ([#1653](https://github.com/oaslananka/boardreadyops/issues/1653)) ([f229b71](https://github.com/oaslananka/boardreadyops/commit/f229b712ea7c1b3b814b6e78cdc136cad43569f6))
* **web:** keep empty delivery handoff on the requested board ([#1657](https://github.com/oaslananka/boardreadyops/issues/1657)) ([080c4d8](https://github.com/oaslananka/boardreadyops/commit/080c4d83d8aa44927ee7214ac80213baedb882ae))
* **web:** preserve project repository handoff context ([#1656](https://github.com/oaslananka/boardreadyops/issues/1656)) ([baabfee](https://github.com/oaslananka/boardreadyops/commit/baabfee337d50098dd4fb1a2c45355587ddf99d0))
* **web:** preserve repository scope across delivery navigation ([#1655](https://github.com/oaslananka/boardreadyops/issues/1655)) ([f2da6f8](https://github.com/oaslananka/boardreadyops/commit/f2da6f8e8729d6e5aec1d1a39dc6e01252edb645))
* **web:** preserve repository scope from board history ([#1660](https://github.com/oaslananka/boardreadyops/issues/1660)) ([d72e55a](https://github.com/oaslananka/boardreadyops/commit/d72e55a078414dafb10634c83a8e84057ef548d7))
* **web:** preserve Review repository scope in Run history ([#1658](https://github.com/oaslananka/boardreadyops/issues/1658)) ([1ee2554](https://github.com/oaslananka/boardreadyops/commit/1ee2554e4d6a1f53bafbb331ab497a868ee58647))

## [1.74.0](https://github.com/oaslananka/boardreadyops/compare/v1.72.0...v1.74.0) (2026-11-29)


This release supersedes the unpublished 1.73.0 candidate (#1506) and includes changes since the last published release, 1.72.0. Customer-specific manufacturing acceptance and roadmap milestones remain independently tracked.

### Licensing

* Project-authored source adopts AGPL-3.0-only and removes CLA requirements ([#1565](https://github.com/oaslananka/boardreadyops/pull/1565)); third-party license obligations remain in NOTICE.

### Features

* **cloud:** add bounded single-pass worker mode ([#1537](https://github.com/oaslananka/boardreadyops/issues/1537)) ([eb67505](https://github.com/oaslananka/boardreadyops/commit/eb6750519266950151e9c500f4849b5b2b424b5b))
* **cloud:** add opt-in Neon lifecycle Function for durable jobs ([#1543](https://github.com/oaslananka/boardreadyops/issues/1543)) ([f26e354](https://github.com/oaslananka/boardreadyops/commit/f26e3545c972c79348db461f478055aa44cee4e0))
* **cloud:** add opt-in short-lived signed manufacturing downloads via GitHub Actions ([#1533](https://github.com/oaslananka/boardreadyops/issues/1533)) ([121367b](https://github.com/oaslananka/boardreadyops/commit/121367bbe9b52d86e711a966c040de814e084836))
* **cloud:** fence Neon worker passes with PostgreSQL ownership ([#1541](https://github.com/oaslananka/boardreadyops/issues/1541)) ([6dd940d](https://github.com/oaslananka/boardreadyops/commit/6dd940d2a40c11e561e767bed4b150e5bfbf24f1))
* **cloud:** migrate production control plane to Vercel and Neon ([#1564](https://github.com/oaslananka/boardreadyops/issues/1564)) ([4b64b77](https://github.com/oaslananka/boardreadyops/commit/4b64b7714d30655c8164645e29bc6f29cac694b2))
* **cloud:** prepare verified private manufacturing archive transfers ([#1555](https://github.com/oaslananka/boardreadyops/issues/1555)) ([9dcb560](https://github.com/oaslananka/boardreadyops/commit/9dcb5608f00ebc5b68ce155d3804a0bc6a1edfaf))
* **cloud:** process durable GitHub outbox in opt-in Neon pass ([#1545](https://github.com/oaslananka/boardreadyops/issues/1545)) ([aff1285](https://github.com/oaslananka/boardreadyops/commit/aff128597e39e6d558e88b1d282d03bbffc15dba))
* **cloud:** reconcile GitHub results in opt-in Neon pass ([#1547](https://github.com/oaslananka/boardreadyops/issues/1547)) ([70567a8](https://github.com/oaslananka/boardreadyops/commit/70567a891d70e26b95a99eb87d23ce12df39c1ed))
* **cloud:** reconcile lifecycle states in scheduled function ([#1551](https://github.com/oaslananka/boardreadyops/issues/1551)) ([776aaae](https://github.com/oaslananka/boardreadyops/commit/776aaae45c62cbefa205b4531c5dea3ccfc9521c))
* **cloud:** support bounded SQL retention in scheduled function ([#1553](https://github.com/oaslananka/boardreadyops/issues/1553)) ([9124f54](https://github.com/oaslananka/boardreadyops/commit/9124f5407c7bbf092727e3b0afddfae5bfa733a9))
* **cloud:** validate Neon schedule worker invocations ([#1539](https://github.com/oaslananka/boardreadyops/issues/1539)) ([9e79246](https://github.com/oaslananka/boardreadyops/commit/9e79246fd2fe83bf6703f3101200dd318a8a07ab))
* **platform:** stage free beta and no-spend IaC blueprint ([#1529](https://github.com/oaslananka/boardreadyops/issues/1529)) ([e1765b5](https://github.com/oaslananka/boardreadyops/commit/e1765b5d9ebd4ef8b14c8ed19d857798748182bd))
* **review:** opt in to observed BOM publication ([#1527](https://github.com/oaslananka/boardreadyops/issues/1527)) ([ec5aee3](https://github.com/oaslananka/boardreadyops/commit/ec5aee3ac534111bdb9729764fff2b721d7860ee))
* **review:** publish source-bound KiCad evidence from a signed-in browser ([#1511](https://github.com/oaslananka/boardreadyops/issues/1511)) ([8238d62](https://github.com/oaslananka/boardreadyops/commit/8238d621451e1383c49294c77103b7e94d4e5e48))
* **review:** surface same-commit run artifacts ([#1607](https://github.com/oaslananka/boardreadyops/issues/1607)) ([4a1db72](https://github.com/oaslananka/boardreadyops/commit/4a1db72fa1c5620f287b70b014efce7eced53864))
* **web:** connect hardware review and evidence journey ([#1579](https://github.com/oaslananka/boardreadyops/issues/1579)) ([a3eb5b7](https://github.com/oaslananka/boardreadyops/commit/a3eb5b797336c5a056918ec9a29d44b44e5d5ed3))
* **web:** guide hardware reviewers through manufacturing handoff ([#1515](https://github.com/oaslananka/boardreadyops/issues/1515)) ([00fcff7](https://github.com/oaslananka/boardreadyops/commit/00fcff71c540af54a71ab4f387846a00fa1796e3))
* **web:** inspect GitHub Actions manufacturing ZIP without extraction ([#1584](https://github.com/oaslananka/boardreadyops/issues/1584)) ([e1338d3](https://github.com/oaslananka/boardreadyops/commit/e1338d3b7c64727cea66f65f1fbe8325224122cf))
* **web:** preview authorized KiCad artwork in first-use panels ([#1512](https://github.com/oaslananka/boardreadyops/issues/1512)) ([f7e4361](https://github.com/oaslananka/boardreadyops/commit/f7e4361d35626d62537efb2f7aacb6d0530b5afe))
* **web:** preview verified BOM and fabrication archives locally ([#1580](https://github.com/oaslananka/boardreadyops/issues/1580)) ([3e0e6d4](https://github.com/oaslananka/boardreadyops/commit/3e0e6d496ef798d822b2b28631f6bc53021b64a0))
* **web:** preview verified manufacturing archives in one click ([#1591](https://github.com/oaslananka/boardreadyops/issues/1591)) ([fb38a44](https://github.com/oaslananka/boardreadyops/commit/fb38a445cba4c3d8c43cf336cafc24f621ec9f53))


### Bug Fixes

* **ci:** align local toolchain docs lock and OSV manifest ([#1619](https://github.com/oaslananka/boardreadyops/issues/1619)) ([54b9df0](https://github.com/oaslananka/boardreadyops/commit/54b9df0cde633c26aad0b35b892bdbf78d86403e))
* **ci:** gate container builds on shared npm readiness ([#1495](https://github.com/oaslananka/boardreadyops/issues/1495)) ([2bca450](https://github.com/oaslananka/boardreadyops/commit/2bca4503b844a0408412a246bb977bf69e3d77ae))
* **ci:** make contributor validation reliable across Windows and clean checkouts ([#1620](https://github.com/oaslananka/boardreadyops/issues/1620)) ([e625fb1](https://github.com/oaslananka/boardreadyops/commit/e625fb18deefcc78858491295382108f47680b85))
* **ci:** preserve bounded nightly mutation progress ([#1635](https://github.com/oaslananka/boardreadyops/issues/1635)) ([23c7b31](https://github.com/oaslananka/boardreadyops/commit/23c7b31da1dccc60e57130e097b37069a58e750e)), relates to [#1634](https://github.com/oaslananka/boardreadyops/issues/1634)
* **ci:** preserve clean source for signed manufacturing export ([#1516](https://github.com/oaslananka/boardreadyops/issues/1516)) ([246d37f](https://github.com/oaslananka/boardreadyops/commit/246d37fdcdf99e4a26487b050f4395c55b0c769f))
* **ci:** reconcile superseded unpublished release ([#1648](https://github.com/oaslananka/boardreadyops/issues/1648)) ([dd7c599](https://github.com/oaslananka/boardreadyops/commit/dd7c59930e8a0e83f90744cb6507ebc67b2662d4)), relates to [#758](https://github.com/oaslananka/boardreadyops/issues/758)
* **ci:** validate runner and restore identity on native platforms ([#1629](https://github.com/oaslananka/boardreadyops/issues/1629)) ([c282d59](https://github.com/oaslananka/boardreadyops/commit/c282d59a5c734582769ba9ca1683224bfba0f385))
* **cloud:** accept signed manufacturing archives on serverless runtimes ([#1573](https://github.com/oaslananka/boardreadyops/issues/1573)) ([5a30844](https://github.com/oaslananka/boardreadyops/commit/5a3084465536ba0265ed4a7ca2cefa8cba582eda))
* **cloud:** add authenticated daily worker recovery on Vercel Hobby ([#1567](https://github.com/oaslananka/boardreadyops/issues/1567)) ([611e400](https://github.com/oaslananka/boardreadyops/commit/611e400321b8b9cc87436a576a68a910fe57e6f2))
* **cloud:** allow additive explicitly scoped rollout canaries ([#1613](https://github.com/oaslananka/boardreadyops/issues/1613)) ([43d71d2](https://github.com/oaslananka/boardreadyops/commit/43d71d2387047cb0ec220eef83637c0d37463c4b))
* **cloud:** allow additive single-repository readiness pilot ([#1571](https://github.com/oaslananka/boardreadyops/issues/1571)) ([f942b9a](https://github.com/oaslananka/boardreadyops/commit/f942b9a4aa881ad0e8b868cb4922fc3e9f91652b))
* **cloud:** forward measured readiness in signed hosted results ([#1597](https://github.com/oaslananka/boardreadyops/issues/1597)) ([0f0eb38](https://github.com/oaslananka/boardreadyops/commit/0f0eb383df3f831e042d34a0d03b3cf68f71e5f8))
* **cloud:** package Neon Function as standalone ESM entry ([#1549](https://github.com/oaslananka/boardreadyops/issues/1549)) ([0b8e9eb](https://github.com/oaslananka/boardreadyops/commit/0b8e9eb7320d85f5c5b5176275efd759f3d792f7))
* **cloud:** prioritize customer PR and revocation webhook jobs ([#1568](https://github.com/oaslananka/boardreadyops/issues/1568)) ([9037f19](https://github.com/oaslananka/boardreadyops/commit/9037f1974e42135799d2d367fe337711f70173e3))
* **cloud:** reject foreign production runtime ownership before deploy ([#1500](https://github.com/oaslananka/boardreadyops/issues/1500)) ([b5db8a5](https://github.com/oaslananka/boardreadyops/commit/b5db8a5331e7af827c701623b6da194477126682))
* **cloud:** require a matching persisted callback receipt ([#1498](https://github.com/oaslananka/boardreadyops/issues/1498)) ([ac25afa](https://github.com/oaslananka/boardreadyops/commit/ac25afa91cd08d65efc87ea9498bc8d7c46c8526))
* **cloud:** run KiCad from trusted pinned OCI in hosted checks ([#1572](https://github.com/oaslananka/boardreadyops/issues/1572)) ([045b47a](https://github.com/oaslananka/boardreadyops/commit/045b47afcb5beee62b6e845da2a36b7f4c7fac17))
* **cloud:** trust same-repository PRs on forked projects ([#1614](https://github.com/oaslananka/boardreadyops/issues/1614)) ([2c4fd89](https://github.com/oaslananka/boardreadyops/commit/2c4fd89bb36655563b06967654256e9c4bd23d70))
* **cloud:** use released BOM-capable Action in hosted checks ([#1600](https://github.com/oaslananka/boardreadyops/issues/1600)) ([5414139](https://github.com/oaslananka/boardreadyops/commit/54141390cdb0d6f73f0b2a9f8ac667f2c2a08dbd))
* **cloud:** use verified project-scoped Action in hosted checks ([#1602](https://github.com/oaslananka/boardreadyops/issues/1602)) ([ae8d480](https://github.com/oaslananka/boardreadyops/commit/ae8d4800e27f285c49282dd3a7c9c434e861c56a))
* **cloud:** use verified project-scoped BOM Action for hosted reviews ([#1605](https://github.com/oaslananka/boardreadyops/issues/1605)) ([387021c](https://github.com/oaslananka/boardreadyops/commit/387021cee79a946ac1e19d782f7d5b9b1e5f5a79))
* **cloud:** verify GitHub-signed manufacturing evidence without gh CLI ([#1575](https://github.com/oaslananka/boardreadyops/issues/1575)) ([755f773](https://github.com/oaslananka/boardreadyops/commit/755f7731869bc38927e5b2d11d93f3fbf5a493c0))
* **cloud:** wake bounded worker after dashboard actions ([#1574](https://github.com/oaslananka/boardreadyops/issues/1574)) ([163b7b5](https://github.com/oaslananka/boardreadyops/commit/163b7b5b617f95b43825df4e9ab5b110beeb83e6))
* **db:** recover legacy callback dead letters with guarded operator flow ([#1497](https://github.com/oaslananka/boardreadyops/issues/1497)) ([880252f](https://github.com/oaslananka/boardreadyops/commit/880252f0e0c3893ab809950f350117e39a92b848))
* **deliveries:** surface signed Run archives ([#1558](https://github.com/oaslananka/boardreadyops/issues/1558)) ([2afc0cf](https://github.com/oaslananka/boardreadyops/commit/2afc0cf71274f57e039b60af418a621319e9a01c))
* **demo:** restore real KiCad golden schematic BOM evidence ([#1520](https://github.com/oaslananka/boardreadyops/issues/1520)) ([7aa6646](https://github.com/oaslananka/boardreadyops/commit/7aa664609c1ac24d51c19bbf7e94216b5576a4ef))
* **deps:** authorize valid Mend Renovate branch names ([#1627](https://github.com/oaslananka/boardreadyops/issues/1627)) ([0ef175b](https://github.com/oaslananka/boardreadyops/commit/0ef175be546e23257d7a551822f51e505703b8fb))
* **deps:** patch Effect ReDoS vulnerability CVE-2026-121707 ([#1617](https://github.com/oaslananka/boardreadyops/issues/1617)) ([eb4adae](https://github.com/oaslananka/boardreadyops/commit/eb4adae76aa827e3dd43b44525bbc44af54912dc))
* **deps:** patch Next.js November security advisories ([#1578](https://github.com/oaslananka/boardreadyops/issues/1578)) ([8ca19c6](https://github.com/oaslananka/boardreadyops/commit/8ca19c6a27a8387289aa7a804e9dbbaad5c4fe43))
* **docs:** align published release references with immutable tags ([#1621](https://github.com/oaslananka/boardreadyops/issues/1621)) ([c4da69b](https://github.com/oaslananka/boardreadyops/commit/c4da69b9731237fad491ed8be12c420b19c234cd))
* **docs:** repair private local-first onboarding link ([#1641](https://github.com/oaslananka/boardreadyops/issues/1641)) ([0c6408b](https://github.com/oaslananka/boardreadyops/commit/0c6408be2707a9eed82d64bcee38e29a4bd1f31d)), relates to [#1161](https://github.com/oaslananka/boardreadyops/issues/1161)
* **enterprise:** bound remote execution failure diagnostics ([#1643](https://github.com/oaslananka/boardreadyops/issues/1643)) ([b3ad734](https://github.com/oaslananka/boardreadyops/commit/b3ad7348744ccdccbefb3165bce4890d114ab6b1)), relates to [#41](https://github.com/oaslananka/boardreadyops/issues/41)
* **enterprise:** bound runner artifact reads before transfer ([#1628](https://github.com/oaslananka/boardreadyops/issues/1628)) ([d908b26](https://github.com/oaslananka/boardreadyops/commit/d908b26b956b6470051f107edc4862bc27d603ed))
* **governance:** reconcile branch protection without blind writes ([#1626](https://github.com/oaslananka/boardreadyops/issues/1626)) ([76316d8](https://github.com/oaslananka/boardreadyops/commit/76316d80714dc2405c553b623c3ef57865fb9104))
* **infra:** scope free-beta resources to verified accounts ([#1531](https://github.com/oaslananka/boardreadyops/issues/1531)) ([6167b4a](https://github.com/oaslananka/boardreadyops/commit/6167b4a61a9dee25dbeb7a318bd633089d347b14))
* **kicad:** map native DRC anchors on verified rounded boards ([#1509](https://github.com/oaslananka/boardreadyops/issues/1509)) ([f2d1381](https://github.com/oaslananka/boardreadyops/commit/f2d13819c234803f6ed47554e37058b9ade010dc))
* **manufacturing:** bind signed export to trusted workflow ref ([#1611](https://github.com/oaslananka/boardreadyops/issues/1611)) ([1f7366a](https://github.com/oaslananka/boardreadyops/commit/1f7366ab4e08a55245a9fc357f546574ca777364))
* **onboarding:** offer reviewed repair for failed setup probes ([#1583](https://github.com/oaslananka/boardreadyops/issues/1583)) ([87d27b5](https://github.com/oaslananka/boardreadyops/commit/87d27b519ab21a068fac39cc0ce45a314a154a25))
* **onboarding:** preserve compatible existing readiness workflow ([#1502](https://github.com/oaslananka/boardreadyops/issues/1502)) ([4479a2f](https://github.com/oaslananka/boardreadyops/commit/4479a2f9ca6ed26607e543c57ffaa3eef4de40d9))
* **onboarding:** validate setup without target source checkout ([#1581](https://github.com/oaslananka/boardreadyops/issues/1581)) ([c8daea8](https://github.com/oaslananka/boardreadyops/commit/c8daea81e393a38ed000355855a7995280df6840))
* **privacy:** bound sealed export reads and clear private buffers ([#1630](https://github.com/oaslananka/boardreadyops/issues/1630)) ([51ff6df](https://github.com/oaslananka/boardreadyops/commit/51ff6dffa6a2290b478499537c86d12a5f73129d))
* **privacy:** clear export preparation and verification buffers ([#1631](https://github.com/oaslananka/boardreadyops/issues/1631)) ([297ff1a](https://github.com/oaslananka/boardreadyops/commit/297ff1a17462b78e87061267a7bfc4a626884a31))
* **privacy:** fence consistent snapshot buffer ownership ([#1632](https://github.com/oaslananka/boardreadyops/issues/1632)) ([127ee9e](https://github.com/oaslananka/boardreadyops/commit/127ee9eca062a12483de94ef7362ef5c8e882b4c))
* **release:** bind attestation signer to workflow SHA, source to reviewed SHA ([#1521](https://github.com/oaslananka/boardreadyops/issues/1521)) ([c608852](https://github.com/oaslananka/boardreadyops/commit/c6088520662e967ae6e6c7c8c86c63de0f0c7b7c))
* **release:** preserve reviewed export source identity ([#1623](https://github.com/oaslananka/boardreadyops/issues/1623)) ([8683ba6](https://github.com/oaslananka/boardreadyops/commit/8683ba65f98e450e9a9c37a82824a982aecf2ec2))
* **release:** reject empty audit clause mappings ([#1642](https://github.com/oaslananka/boardreadyops/issues/1642)) ([22cfa30](https://github.com/oaslananka/boardreadyops/commit/22cfa30558b1349a9e733961958a2ea96f3364d6)), relates to [#757](https://github.com/oaslananka/boardreadyops/issues/757)
* **review:** bind native PCB previews to committed source ([#1505](https://github.com/oaslananka/boardreadyops/issues/1505)) ([07d7a85](https://github.com/oaslananka/boardreadyops/commit/07d7a85e6d3dc70e0c87512c7a7356e4b2973c7b))
* **review:** render complete KiCad hierarchical schematic sheets ([#1508](https://github.com/oaslananka/boardreadyops/issues/1508)) ([2b6d69d](https://github.com/oaslananka/boardreadyops/commit/2b6d69de3a7adbf394949c275ea2760d57f33be3))
* **review:** resolve current policy from repository owner ([#1637](https://github.com/oaslananka/boardreadyops/issues/1637)) ([35fdae3](https://github.com/oaslananka/boardreadyops/commit/35fdae3a1193bc841d0151a7088272d8a1a6a5c1)), relates to [#45](https://github.com/oaslananka/boardreadyops/issues/45)
* **review:** reveal rule configuration before browser publication ([#1606](https://github.com/oaslananka/boardreadyops/issues/1606)) ([c6ef560](https://github.com/oaslananka/boardreadyops/commit/c6ef5602be243d556d2e707dd6a800afdcdc201d))
* **review:** scope BOM evidence to selected PCB project ([#1604](https://github.com/oaslananka/boardreadyops/issues/1604)) ([a4f917f](https://github.com/oaslananka/boardreadyops/commit/a4f917f8fc46cb433868d5fc05daee2a7ac4aa61))
* **review:** show native PCB first and surface verified board findings ([#1510](https://github.com/oaslananka/boardreadyops/issues/1510)) ([f25ee86](https://github.com/oaslananka/boardreadyops/commit/f25ee86a8b326d61c5ddaad6e1291f1db397a6ff))
* **review:** validate opted-in native artwork before publish ([#1507](https://github.com/oaslananka/boardreadyops/issues/1507)) ([0ea560e](https://github.com/oaslananka/boardreadyops/commit/0ea560eb38b4ce63ebceac83810b04047a24b8cb))
* **rules:** isolate manufacturing evidence per KiCad project ([#1601](https://github.com/oaslananka/boardreadyops/issues/1601)) ([d07f7af](https://github.com/oaslananka/boardreadyops/commit/d07f7af1fa9f18796274eff8debcdb1603de63f1))
* **security:** reject repeated extglob patterns in repository-controlled file scans ([#1594](https://github.com/oaslananka/boardreadyops/issues/1594)) ([f87d9fc](https://github.com/oaslananka/boardreadyops/commit/f87d9fc1ba8d7956b4c3b6cf313b02ddefe5149e))
* **settings:** prevent duplicated loading shell and mobile overflow ([#1560](https://github.com/oaslananka/boardreadyops/issues/1560)) ([6eebfd3](https://github.com/oaslananka/boardreadyops/commit/6eebfd3945c876c3d1b2b3b83d4a832fb405e0c3))
* **ux:** download signed manufacturing archives from run overview ([#1557](https://github.com/oaslananka/boardreadyops/issues/1557)) ([872e403](https://github.com/oaslananka/boardreadyops/commit/872e40319b8701c846bdb6b3edd394c6cd4f2be7))
* **web:** align signed-in page widths and explain failed setup probes ([#1562](https://github.com/oaslananka/boardreadyops/issues/1562)) ([efbd24c](https://github.com/oaslananka/boardreadyops/commit/efbd24c45a04fddb19c50373be3437f9a1e157c2))
* **web:** avoid unverified readiness release claims ([#1596](https://github.com/oaslananka/boardreadyops/issues/1596)) ([f44c348](https://github.com/oaslananka/boardreadyops/commit/f44c348e4ecd267bf0fd3a20c701b6a5498037ce))
* **web:** clarify missing review-linked run ([#1647](https://github.com/oaslananka/boardreadyops/issues/1647)) ([4c15169](https://github.com/oaslananka/boardreadyops/commit/4c15169aa49218f6e6a1cf75dc096b02d258ea0d)), relates to [#1161](https://github.com/oaslananka/boardreadyops/issues/1161)
* **web:** condense repeated findings into accessible rule groups ([#1616](https://github.com/oaslananka/boardreadyops/issues/1616)) ([2bf4dee](https://github.com/oaslananka/boardreadyops/commit/2bf4dee62494f5bc43a6cce1056d141e2b54708f))
* **web:** disclose policy management and enforcement limits ([#1638](https://github.com/oaslananka/boardreadyops/issues/1638)) ([8cc196c](https://github.com/oaslananka/boardreadyops/commit/8cc196c57e3ba9b88b6d7bd6f9c0b68cb3d832ff)), relates to [#45](https://github.com/oaslananka/boardreadyops/issues/45)
* **web:** distinguish GitHub reports from managed manufacturing artifacts ([#1615](https://github.com/oaslananka/boardreadyops/issues/1615)) ([23427e4](https://github.com/oaslananka/boardreadyops/commit/23427e41c7baad5648430215f4a63e0aaeb687d1))
* **web:** distinguish recorded review checks from current policy ([#1636](https://github.com/oaslananka/boardreadyops/issues/1636)) ([8907657](https://github.com/oaslananka/boardreadyops/commit/89076575992c2de5661b233402e003680b71b79e)), relates to [#45](https://github.com/oaslananka/boardreadyops/issues/45)
* **web:** enable signed relative manufacturing archive preview ([#1592](https://github.com/oaslananka/boardreadyops/issues/1592)) ([596fa26](https://github.com/oaslananka/boardreadyops/commit/596fa2651c210e14a4398190523f89752c001b5c))
* **web:** give explicit readiness reruns fresh idempotency scope ([#1518](https://github.com/oaslananka/boardreadyops/issues/1518)) ([8c4688c](https://github.com/oaslananka/boardreadyops/commit/8c4688c04b03f5c5733e172c9b7f6d92311303af))
* **web:** guide empty deliveries to the next eligible step ([#1525](https://github.com/oaslananka/boardreadyops/issues/1525)) ([1593bf6](https://github.com/oaslananka/boardreadyops/commit/1593bf6613284a5e6dc3ecda366e9e17d358c335))
* **web:** guide public run viewers to sign in before actions ([#1633](https://github.com/oaslananka/boardreadyops/issues/1633)) ([18a2522](https://github.com/oaslananka/boardreadyops/commit/18a252261a57ea0e358af281650d63df65807e0a))
* **web:** guide repository linking and enforce durable delivery evidence ([#1608](https://github.com/oaslananka/boardreadyops/issues/1608)) ([19abf21](https://github.com/oaslananka/boardreadyops/commit/19abf21485d5c4bde9e990a24fcef8f103d0388f))
* **web:** guide signed archive repository linking ([#1610](https://github.com/oaslananka/boardreadyops/issues/1610)) ([8dce79d](https://github.com/oaslananka/boardreadyops/commit/8dce79d55d31a905da1648d55550221f3c787da7))
* **web:** guide verified setup into hardware pull requests ([#1595](https://github.com/oaslananka/boardreadyops/issues/1595)) ([7e56b9e](https://github.com/oaslananka/boardreadyops/commit/7e56b9e455bbe3632dc14d019bc796896c69910e))
* **web:** identify non-enforced team-only policies ([#1645](https://github.com/oaslananka/boardreadyops/issues/1645)) ([5bbde8a](https://github.com/oaslananka/boardreadyops/commit/5bbde8af9a29a7185aaf02f3abd0cb5f23862b59)), relates to [#45](https://github.com/oaslananka/boardreadyops/issues/45)
* **web:** keep Review-to-Deliveries evidence scoped to the board ([#1589](https://github.com/oaslananka/boardreadyops/issues/1589)) ([930b1ee](https://github.com/oaslananka/boardreadyops/commit/930b1ee4d6870160211a785134a777b6e783ec42))
* **web:** keep rollout-gated first-use actions board-specific ([#1593](https://github.com/oaslananka/boardreadyops/issues/1593)) ([e575b6d](https://github.com/oaslananka/boardreadyops/commit/e575b6d0226c05f88fdbb8180515ecfa08c690ee))
* **web:** keep run identifiers out of public support guidance ([#1640](https://github.com/oaslananka/boardreadyops/issues/1640)) ([2093a7e](https://github.com/oaslananka/boardreadyops/commit/2093a7ef337cd454905d86ce2da157c14ba63f40)), relates to [#44](https://github.com/oaslananka/boardreadyops/issues/44)
* **web:** link Review BOM checks to the source Run ([#1524](https://github.com/oaslananka/boardreadyops/issues/1524)) ([61ed7fb](https://github.com/oaslananka/boardreadyops/commit/61ed7fb2e9b964686fb785e0e1da61c80dcbecef))
* **web:** make free-beta manufacturing delivery path actionable ([#1586](https://github.com/oaslananka/boardreadyops/issues/1586)) ([db3ff2b](https://github.com/oaslananka/boardreadyops/commit/db3ff2bb80e34991cfd2fab7768a26144ecd0a35))
* **web:** make missing BOM run evidence actionable ([#1526](https://github.com/oaslananka/boardreadyops/issues/1526)) ([906ab09](https://github.com/oaslananka/boardreadyops/commit/906ab096936b216760d4000793b0aa7bc51e9c42))
* **web:** mark failed export status refresh unavailable ([#1644](https://github.com/oaslananka/boardreadyops/issues/1644)) ([a7046e9](https://github.com/oaslananka/boardreadyops/commit/a7046e9160cd0f5a3b008ff42b814b69b6f23543)), relates to [#44](https://github.com/oaslananka/boardreadyops/issues/44)
* **web:** offer reviewed repair for pending repository setup ([#1612](https://github.com/oaslananka/boardreadyops/issues/1612)) ([f90de7e](https://github.com/oaslananka/boardreadyops/commit/f90de7e47e126578e8ecb0854fdd0a9e66289992))
* **web:** polish UI components, canvas touch handling, and table density ([#1585](https://github.com/oaslananka/boardreadyops/issues/1585)) ([ad8ac45](https://github.com/oaslananka/boardreadyops/commit/ad8ac45032023d36c229212071af2aa58ddc83ac))
* **web:** preserve attested archives across terminal results ([#1522](https://github.com/oaslananka/boardreadyops/issues/1522)) ([3c5021f](https://github.com/oaslananka/boardreadyops/commit/3c5021f4d1d819dc6aa3273e6edecdcd0ab2d830))
* **web:** preserve linked repository in delivery setup navigation ([#1609](https://github.com/oaslananka/boardreadyops/issues/1609)) ([f34081a](https://github.com/oaslananka/boardreadyops/commit/f34081a706a0108bc4ee318e8ffb9c823b4c70cb))
* **web:** prioritize findings in run investigation ([#1499](https://github.com/oaslananka/boardreadyops/issues/1499)) ([3c517a7](https://github.com/oaslananka/boardreadyops/commit/3c517a7ef200a00f4fa588e88f7ed9900ba72cb1))
* **web:** scope external review links to repository tenant and bound v2 uploads ([#1587](https://github.com/oaslananka/boardreadyops/issues/1587)) ([ed4c361](https://github.com/oaslananka/boardreadyops/commit/ed4c361d2a969d2d162661ccc91e34ad31e44fca))
* **web:** separate readiness pass from manufacturing approval ([#1599](https://github.com/oaslananka/boardreadyops/issues/1599)) ([a31d05e](https://github.com/oaslananka/boardreadyops/commit/a31d05ef84a735dd5e4b322a218a0ea86a028ac8))
* **web:** ship vulnerability-clean Alpine runtime with verified GitHub CLI ([#1514](https://github.com/oaslananka/boardreadyops/issues/1514)) ([96d879e](https://github.com/oaslananka/boardreadyops/commit/96d879e2cf4fad9d38afa14d9f0bea5e4a491180))
* **web:** show outcome-aware review guidance after readiness ([#1523](https://github.com/oaslananka/boardreadyops/issues/1523)) ([26cff44](https://github.com/oaslananka/boardreadyops/commit/26cff441af69d2a94340fabdea1a788d8297f697))
* **web:** show paused live updates while offline ([#1646](https://github.com/oaslananka/boardreadyops/issues/1646)) ([01e99ac](https://github.com/oaslananka/boardreadyops/commit/01e99ac8afd496badda39e8655b384b1a6910486)), relates to [#25](https://github.com/oaslananka/boardreadyops/issues/25)
* **web:** show persisted signed readiness in run details ([#1598](https://github.com/oaslananka/boardreadyops/issues/1598)) ([e73ff4b](https://github.com/oaslananka/boardreadyops/commit/e73ff4bc44282487ba7fc9967e4a5223ae44adf6))
* **web:** show truthful first-run actions during Cloud rollout ([#1496](https://github.com/oaslananka/boardreadyops/issues/1496)) ([9cd2102](https://github.com/oaslananka/boardreadyops/commit/9cd21027b7ed2b2fb0e6c45d699b75c5c85946ec))
* **web:** show verified review examples when hosted checks are gated ([#1570](https://github.com/oaslananka/boardreadyops/issues/1570)) ([a110fda](https://github.com/oaslananka/boardreadyops/commit/a110fda3fbc5e1d991a55a84a1ba9d81465fdccb))
* **web:** surface hosted rollout limits before setup PR ([#1501](https://github.com/oaslananka/boardreadyops/issues/1501)) ([4816cec](https://github.com/oaslananka/boardreadyops/commit/4816cec6c952c842e1dcad847176c25590f01d75))
* **web:** validate external review link requests before DB acquisition ([#1588](https://github.com/oaslananka/boardreadyops/issues/1588)) ([fb74253](https://github.com/oaslananka/boardreadyops/commit/fb7425395d2e429d25b160e4b0ba1db7dcdbcd0d))

## [1.72.0](https://github.com/oaslananka/boardreadyops/compare/v1.71.1...v1.72.0) (2026-11-12)


### Features

* **cloud:** audit missing GitHub App webhook deliveries safely ([#1485](https://github.com/oaslananka/boardreadyops/issues/1485)) ([3ca4f87](https://github.com/oaslananka/boardreadyops/commit/3ca4f8709c3a9dce60f99f60af15ae577db39a37))
* **privacy:** discover personal uninstall export statuses ([#1469](https://github.com/oaslananka/boardreadyops/issues/1469)) ([6e68915](https://github.com/oaslananka/boardreadyops/commit/6e6891583b56f010e256bdf2f9f49aa350221d2c))
* **privacy:** expose requester-only prepared ZIP controls ([#1467](https://github.com/oaslananka/boardreadyops/issues/1467)) ([b997dc7](https://github.com/oaslananka/boardreadyops/commit/b997dc70f553e0b124a0f0988e50d2ce8d87ca14))
* **privacy:** harden historical user export preflights ([#44](https://github.com/oaslananka/boardreadyops/issues/44)) ([#1405](https://github.com/oaslananka/boardreadyops/issues/1405)) ([3ab6ac9](https://github.com/oaslananka/boardreadyops/commit/3ab6ac981811fdd83651442337d67067cd48ddcf))
* **privacy:** reopen requester-bound export receipts ([#1468](https://github.com/oaslananka/boardreadyops/issues/1468)) ([d8d1f1c](https://github.com/oaslananka/boardreadyops/commit/d8d1f1cde717b6ad00afb358aee6dc9e51b8d599))


### Bug Fixes

* **backup:** report physical artifact evidence in recovery snapshots ([#1481](https://github.com/oaslananka/boardreadyops/issues/1481)) ([89fe987](https://github.com/oaslananka/boardreadyops/commit/89fe987df20e86cb3c958a52347a0070b82af05f))
* **ci:** fail closed on unsupported private ZIP filesystems ([#1444](https://github.com/oaslananka/boardreadyops/issues/1444)) ([af21fc7](https://github.com/oaslananka/boardreadyops/commit/af21fc7525ffdf56a89e8f5cbdcf1bbfa7756a57))
* **ci:** require native OS verification for backup preflight ([#1478](https://github.com/oaslananka/boardreadyops/issues/1478)) ([230fd3b](https://github.com/oaslananka/boardreadyops/commit/230fd3bc1e59b308ef4cf94a574a10c99d0a7821))
* **ci:** treat Launchpad 504 as transient during signed KiCad 10 setup ([#1472](https://github.com/oaslananka/boardreadyops/issues/1472)) ([e19f4ef](https://github.com/oaslananka/boardreadyops/commit/e19f4ef696d5f6d381f028a741f0b0d466be78a4))
* **cli:** distinguish scan completion from hardware readiness ([#1449](https://github.com/oaslananka/boardreadyops/issues/1449)) ([eebe8c5](https://github.com/oaslananka/boardreadyops/commit/eebe8c5139141cc74e02ddcff4810eda5f2a66f0))
* **cli:** reject unknown schema names instead of returning config ([#1440](https://github.com/oaslananka/boardreadyops/issues/1440)) ([2cfb8f5](https://github.com/oaslananka/boardreadyops/commit/2cfb8f5def2b1caf2dd6d1c20b46abbe3d29424a))
* **cloud:** audit acknowledged installation persistence ([#1489](https://github.com/oaslananka/boardreadyops/issues/1489)) ([89b6f7d](https://github.com/oaslananka/boardreadyops/commit/89b6f7de6aad7ef3f8b93a660f2ce127d79139ce))
* **cloud:** audit acknowledged repository selection persistence ([#1490](https://github.com/oaslananka/boardreadyops/issues/1490)) ([399fc57](https://github.com/oaslananka/boardreadyops/commit/399fc57a51f8bfa45fef866e0e196487b3224354))
* **cloud:** count webhook redirects as failed deliveries ([#1486](https://github.com/oaslananka/boardreadyops/issues/1486)) ([7ade6c2](https://github.com/oaslananka/boardreadyops/commit/7ade6c2c1ae12ccebaad7b1964192f1df378a4ba))
* **cloud:** drain web before rolling container shutdown ([#1436](https://github.com/oaslananka/boardreadyops/issues/1436)) ([e634b17](https://github.com/oaslananka/boardreadyops/commit/e634b173eaef2bc2ee4c035c9c33d130bb5ab48f))
* **cloud:** fail cutover witness on any request gap ([#1435](https://github.com/oaslananka/boardreadyops/issues/1435)) ([93670d5](https://github.com/oaslananka/boardreadyops/commit/93670d53aa00ac32c467d0426eb8c864618b560b))
* **cloud:** observe signed no-action webhook acknowledgments ([#1491](https://github.com/oaslananka/boardreadyops/issues/1491)) ([be34e8d](https://github.com/oaslananka/boardreadyops/commit/be34e8d1827feea9a910ea853df8e777b7b2b5fc))
* **cloud:** preserve reconciliation budget for healthy workflow polls ([#1432](https://github.com/oaslananka/boardreadyops/issues/1432)) ([07ec331](https://github.com/oaslananka/boardreadyops/commit/07ec331e9d60121e0687a0bcbda66e259a710a43))
* **cloud:** reject setup context for suspended installations ([#1475](https://github.com/oaslananka/boardreadyops/issues/1475)) ([2722149](https://github.com/oaslananka/boardreadyops/commit/27221498ac408aa845d50c9d9ba837e90b5ba293))
* **cloud:** require database check for clean webhook audits ([#1488](https://github.com/oaslananka/boardreadyops/issues/1488)) ([a7bf921](https://github.com/oaslananka/boardreadyops/commit/a7bf9215c2bbbbd01ee08c2cf0b85aefd74f634f))
* **cloud:** use readiness and drain signals for web rollout ([#1434](https://github.com/oaslananka/boardreadyops/issues/1434)) ([d189a3f](https://github.com/oaslananka/boardreadyops/commit/d189a3f12836f36820482a97d2cdf68562626a32))
* **cloud:** verify GitHub delivery status in webhook audit ([#1487](https://github.com/oaslananka/boardreadyops/issues/1487)) ([e1d4e86](https://github.com/oaslananka/boardreadyops/commit/e1d4e86fd9ecb732b3d3ab4f80e7f45d70844557))
* **core:** categorize native KiCad DRC and ERC findings ([#1451](https://github.com/oaslananka/boardreadyops/issues/1451)) ([c9238aa](https://github.com/oaslananka/boardreadyops/commit/c9238aa41ccc00f5a113791bcca30c025a0b3a7f))
* **db:** allow disabled GitHub repository names to be reused safely ([#1474](https://github.com/oaslananka/boardreadyops/issues/1474)) ([5e4c8e4](https://github.com/oaslananka/boardreadyops/commit/5e4c8e414e46e118769ae9d294111547ea7d3e2a))
* **deploy:** isolate worker handoff from production Compose stack ([#1473](https://github.com/oaslananka/boardreadyops/issues/1473)) ([b20b415](https://github.com/oaslananka/boardreadyops/commit/b20b415885c462eac6761e62c1f764c39b917411))
* **deploy:** support independent rolling web in backup preflight ([#1476](https://github.com/oaslananka/boardreadyops/issues/1476)) ([8b2af30](https://github.com/oaslananka/boardreadyops/commit/8b2af30b56e5aab262fe74d1fd019ded12dba39a))
* **deps:** resolve fast-xml-parser OSV finding in main ([#1455](https://github.com/oaslananka/boardreadyops/issues/1455)) ([f91fe24](https://github.com/oaslananka/boardreadyops/commit/f91fe24870c9d99f21a0ee1c902faa5793ac9fce))
* **github:** honor selected repos and simplify the first-run workflow ([#1470](https://github.com/oaslananka/boardreadyops/issues/1470)) ([f1e835c](https://github.com/oaslananka/boardreadyops/commit/f1e835cec717dd6777e68cbcf177ee3549a8a5be))
* **mcp:** show remote footprint evidence only with valid provenance ([#1465](https://github.com/oaslananka/boardreadyops/issues/1465)) ([1ff7857](https://github.com/oaslananka/boardreadyops/commit/1ff785759e075aff66fb2fdaacca714aa5e99a5f))
* **onboarding:** offer copyable local-first PCB check in Setup ([#1493](https://github.com/oaslananka/boardreadyops/issues/1493)) ([be83cce](https://github.com/oaslananka/boardreadyops/commit/be83cce9ec0c7ee3097df4587f56ca1cff4ef47d))
* **onboarding:** show hosted rollout blocker before setup PR ([#1492](https://github.com/oaslananka/boardreadyops/issues/1492)) ([7224023](https://github.com/oaslananka/boardreadyops/commit/7224023a79c2f213541b9e6be525d973f6023dc8))
* **onboarding:** show truthful setup and verified installation handoff ([#1459](https://github.com/oaslananka/boardreadyops/issues/1459)) ([d64569b](https://github.com/oaslananka/boardreadyops/commit/d64569ba632e9bdc420da2070219f3cffb544646))
* **privacy:** isolate lifecycle form state by installation ([#1460](https://github.com/oaslananka/boardreadyops/issues/1460)) ([c09c62b](https://github.com/oaslananka/boardreadyops/commit/c09c62beadd712873ef581d2dec95f085d667371))
* **privacy:** revalidate export status before disclosing scope ([#1466](https://github.com/oaslananka/boardreadyops/issues/1466)) ([60ff982](https://github.com/oaslananka/boardreadyops/commit/60ff98225bcfd4d9489c9bea6d61b19fe7503a6d))
* **review:** explain black visual diff without implying readiness ([#1431](https://github.com/oaslananka/boardreadyops/issues/1431)) ([4307fc1](https://github.com/oaslananka/boardreadyops/commit/4307fc1407277edd0a0793de7220f165d65c5df1))
* **review:** keep non-spatial comments in discussion ([#1457](https://github.com/oaslananka/boardreadyops/issues/1457)) ([d19ffba](https://github.com/oaslananka/boardreadyops/commit/d19ffba52079ec04cdaa18cae9a929af59247854))
* **review:** navigate from discussion to recorded finding ([#1458](https://github.com/oaslananka/boardreadyops/issues/1458)) ([f070983](https://github.com/oaslananka/boardreadyops/commit/f07098395540251d44c96a4144e359318a6131f1))
* **runs:** guide first-time users through verified GitHub setup ([#1463](https://github.com/oaslananka/boardreadyops/issues/1463)) ([266c46b](https://github.com/oaslananka/boardreadyops/commit/266c46bbc36bba6dab0b2206143178920cc4d91b))
* **ux:** select authorized repository directly from project sources ([#1479](https://github.com/oaslananka/boardreadyops/issues/1479)) ([5167b95](https://github.com/oaslananka/boardreadyops/commit/5167b9521c61c8ff6c2306957ec7a5a012915ea4))
* **web:** bring recorded design artwork forward on mobile ([#1441](https://github.com/oaslananka/boardreadyops/issues/1441)) ([4f74038](https://github.com/oaslananka/boardreadyops/commit/4f74038fd5b4049b61979b5e527d715809ff5f37))
* **web:** choose authorized repository before setup policy ([#1445](https://github.com/oaslananka/boardreadyops/issues/1445)) ([d6aa5b7](https://github.com/oaslananka/boardreadyops/commit/d6aa5b73d52f32f72d295d2269488b9d6a18a5c3))
* **web:** guide first review without creating workspace project ([#1452](https://github.com/oaslananka/boardreadyops/issues/1452)) ([81e0cfd](https://github.com/oaslananka/boardreadyops/commit/81e0cfd72af3cff17bb3fff006d59c521a2cc1ea))
* **web:** keep unsigned-run verdict concise above board artwork ([#1442](https://github.com/oaslananka/boardreadyops/issues/1442)) ([3e9d1c4](https://github.com/oaslananka/boardreadyops/commit/3e9d1c46a828d91ee26a04e2c41d36ff71862e5c))
* **web:** make first-run setup reachable from chosen repository ([#1447](https://github.com/oaslananka/boardreadyops/issues/1447)) ([f1b902a](https://github.com/oaslananka/boardreadyops/commit/f1b902add42eb7842a71eb1e79331b76121f6004))
* **web:** open exact schematic sheet for recorded finding ([#1453](https://github.com/oaslananka/boardreadyops/issues/1453)) ([fadad9f](https://github.com/oaslananka/boardreadyops/commit/fadad9f8ef52a94cb1283950759cef6ffaedd15b))
* **web:** open selected review finding from overview marker ([#1454](https://github.com/oaslananka/boardreadyops/issues/1454)) ([3be32ef](https://github.com/oaslananka/boardreadyops/commit/3be32efb4206c71c6cd32769f5fbe1d10198f841))
* **web:** present public hardware reviews as read-only to guests ([#1456](https://github.com/oaslananka/boardreadyops/issues/1456)) ([1254468](https://github.com/oaslananka/boardreadyops/commit/12544684f3a51856823c481bce41333bae628349))
* **web:** prioritize source-linked findings during visual review ([#1450](https://github.com/oaslananka/boardreadyops/issues/1450)) ([d9f906b](https://github.com/oaslananka/boardreadyops/commit/d9f906b90cf14a19e83808b223650baa37db526f))
* **web:** show PCB first on narrow run inspection ([#1446](https://github.com/oaslananka/boardreadyops/issues/1446)) ([cd04d6f](https://github.com/oaslananka/boardreadyops/commit/cd04d6f7d08f0ffd860d6fab926ca1fc0b7ef2e6))
* **worker:** enforce exclusive PostgreSQL ownership before processing ([#1482](https://github.com/oaslananka/boardreadyops/issues/1482)) ([7129e78](https://github.com/oaslananka/boardreadyops/commit/7129e7812d18d2cd4cb3d73b654bbc389317eb54))

## [1.71.1](https://github.com/oaslananka/boardreadyops/compare/v1.71.0...v1.71.1) (2026-11-09)


### Bug Fixes

* **web:** avoid claiming unrecorded workflow evidence ([#1427](https://github.com/oaslananka/boardreadyops/issues/1427)) ([cf02668](https://github.com/oaslananka/boardreadyops/commit/cf02668a38ed8a1145e0b02c3da6cab442b65126))
* **web:** give rollout-gated repositories a useful next step ([#1424](https://github.com/oaslananka/boardreadyops/issues/1424)) ([149fcc9](https://github.com/oaslananka/boardreadyops/commit/149fcc9b549b81e1bf48c6615137676c63fd9c80))
* **web:** keep partial-run workflow guidance evidence-bound ([#1426](https://github.com/oaslananka/boardreadyops/issues/1426)) ([6a819df](https://github.com/oaslananka/boardreadyops/commit/6a819df222f3fef752e27b29201b5e21b225fdb8))
* **web:** keep repository context in setup journey ([#1422](https://github.com/oaslananka/boardreadyops/issues/1422)) ([930d3a6](https://github.com/oaslananka/boardreadyops/commit/930d3a622e22ee779698444b8423ac2bdb651c7b))
* **web:** lead empty Projects with authorized source evidence ([#1423](https://github.com/oaslananka/boardreadyops/issues/1423)) ([195db2e](https://github.com/oaslananka/boardreadyops/commit/195db2e9cf3d902bd3be5b1bef40414ad9015167))
* **web:** stop inventing Check Runs for unsigned publication records ([#1425](https://github.com/oaslananka/boardreadyops/issues/1425)) ([80a6c9b](https://github.com/oaslananka/boardreadyops/commit/80a6c9b9aff8363959122425765511fd828ee695))
* **web:** take returning visitors to dashboard from final CTA ([#1428](https://github.com/oaslananka/boardreadyops/issues/1428)) ([26e52f6](https://github.com/oaslananka/boardreadyops/commit/26e52f6bfbc1ce256e43594e5163f90a0bf7b00e))

## [1.71.0](https://github.com/oaslananka/boardreadyops/compare/v1.70.0...v1.71.0) (2026-11-08)


### Features

* **web:** surface authorized recorded design evidence on dashboard ([#1161](https://github.com/oaslananka/boardreadyops/issues/1161)) ([#1412](https://github.com/oaslananka/boardreadyops/issues/1412)) ([6072724](https://github.com/oaslananka/boardreadyops/commit/6072724be6b808e51004cc4d76a1b463b7d9df9d))


### Bug Fixes

* **ci:** verify npm tarball before container release ([#1406](https://github.com/oaslananka/boardreadyops/issues/1406)) ([760cf2b](https://github.com/oaslananka/boardreadyops/commit/760cf2b6efc9809bcf549312c77d61df7c486777))
* **export:** revalidate archive authority after ZIP packaging ([#1403](https://github.com/oaslananka/boardreadyops/issues/1403)) ([8d9e979](https://github.com/oaslananka/boardreadyops/commit/8d9e97992f8597d11d8fd408bc419e2c19b1df43))
* **export:** revalidate metadata preview before response ([#1404](https://github.com/oaslananka/boardreadyops/issues/1404)) ([d727aea](https://github.com/oaslananka/boardreadyops/commit/d727aeae7755edb18e32564b8d21454cb509adf1))
* **onboarding:** explain rollout gate before first readiness run ([#446](https://github.com/oaslananka/boardreadyops/issues/446)) ([#1411](https://github.com/oaslananka/boardreadyops/issues/1411)) ([933387f](https://github.com/oaslananka/boardreadyops/commit/933387f2e39a86adb8662cb7827945470f1d3fa7))
* **onboarding:** scope setup permissions to selected installation ([#1407](https://github.com/oaslananka/boardreadyops/issues/1407)) ([7e4fc88](https://github.com/oaslananka/boardreadyops/commit/7e4fc883131fd6d54da4acfb97daabbb475bee00))
* **review:** scope run canvas markers to recorded findings ([#1409](https://github.com/oaslananka/boardreadyops/issues/1409)) ([2c17ed3](https://github.com/oaslananka/boardreadyops/commit/2c17ed3ba8100817c3fb566a0e9357d2678d7165))
* **review:** show available base visuals when run has no head artwork ([#1410](https://github.com/oaslananka/boardreadyops/issues/1410)) ([763a05b](https://github.com/oaslananka/boardreadyops/commit/763a05bacef640e676c8c82581c094fde918a2db))
* **review:** show base-only PCB layers without inventing removal ([#1408](https://github.com/oaslananka/boardreadyops/issues/1408)) ([999d002](https://github.com/oaslananka/boardreadyops/commit/999d0025141066b297cb8e2198794c9ee3ae73b6))
* **web:** install pinned GitHub CLI from official Debian packages ([#1161](https://github.com/oaslananka/boardreadyops/issues/1161)) ([#1415](https://github.com/oaslananka/boardreadyops/issues/1415)) ([ef9fc18](https://github.com/oaslananka/boardreadyops/commit/ef9fc181056547ba2827cd0ff0aeacd9879f684f))
* **web:** use official GitHub asset API in production build ([#1161](https://github.com/oaslananka/boardreadyops/issues/1161)) ([#1413](https://github.com/oaslananka/boardreadyops/issues/1413)) ([6bc8210](https://github.com/oaslananka/boardreadyops/commit/6bc8210fd613773e6c07f6f317f369b6be444b27))

## [1.70.0](https://github.com/oaslananka/boardreadyops/compare/v1.69.0...v1.70.0) (2026-11-04)


### Features

* **action:** opt in to source-bound native Review imagery ([#1346](https://github.com/oaslananka/boardreadyops/issues/1346)) ([49e7ab2](https://github.com/oaslananka/boardreadyops/commit/49e7ab270086f62031be2fa591e70e1c70d0d058))
* **audit:** export reviewer-mapped passport records without compliance claims ([#1066](https://github.com/oaslananka/boardreadyops/issues/1066)) ([30ce470](https://github.com/oaslananka/boardreadyops/commit/30ce470c676a9cc7da1774268944f36e16892159))
* **bom:** acknowledge supply findings ([#949](https://github.com/oaslananka/boardreadyops/issues/949)) ([eaf4c7e](https://github.com/oaslananka/boardreadyops/commit/eaf4c7e00d80c6bc5ba73652f0210d1ea67ccf51))
* **bom:** add tenant-scoped component observation cache ([#944](https://github.com/oaslananka/boardreadyops/issues/944)) ([93be112](https://github.com/oaslananka/boardreadyops/commit/93be1124b1657fbb1e25b2d62f69903c92902799))
* **bom:** add time-bound supply alert suppressions ([#950](https://github.com/oaslananka/boardreadyops/issues/950)) ([da5255f](https://github.com/oaslananka/boardreadyops/commit/da5255f287a2e77543a725091e0846bea28ffa95))
* **bom:** explain supply policy impact ([#953](https://github.com/oaslananka/boardreadyops/issues/953)) ([827525f](https://github.com/oaslananka/boardreadyops/commit/827525fe5b392d6f1343747b2ba75bb24f1d8acc))
* **bom:** normalize compliance supply risk ([#952](https://github.com/oaslananka/boardreadyops/issues/952)) ([06d3d36](https://github.com/oaslananka/boardreadyops/commit/06d3d3628ecf47f2dd78a47e3aaece1496ffc7d1))
* **bom:** normalize stocked supplier count ([#946](https://github.com/oaslananka/boardreadyops/issues/946)) ([1975e14](https://github.com/oaslananka/boardreadyops/commit/1975e1487ad04430eb1d2c39185765a4a3e238a4))
* **bom:** normalize supplier alternate parts ([#951](https://github.com/oaslananka/boardreadyops/issues/951)) ([527d119](https://github.com/oaslananka/boardreadyops/commit/527d11963e7867fd2c3a1a18d8bf5bbc0ed8f6ca))
* **bom:** normalize supply availability signals ([#943](https://github.com/oaslananka/boardreadyops/issues/943)) ([71de654](https://github.com/oaslananka/boardreadyops/commit/71de654f55268026b0d1ac9f8ef403f3e5baaf84))
* **bom:** preserve supply finding provenance ([#942](https://github.com/oaslananka/boardreadyops/issues/942)) ([5e56789](https://github.com/oaslananka/boardreadyops/commit/5e56789c79a48de089e638cc37ad093a26bad27e))
* **bom:** raise zero-stock supply findings ([#947](https://github.com/oaslananka/boardreadyops/issues/947)) ([9a2829e](https://github.com/oaslananka/boardreadyops/commit/9a2829e3f3996a2d3ebc6440e8c959632743f858))
* **bom:** report affected release runs ([#945](https://github.com/oaslananka/boardreadyops/issues/945)) ([d024a98](https://github.com/oaslananka/boardreadyops/commit/d024a98870f9e70c8fefa477c09e251a2915632f))
* **ci:** daily release preparation and explicit one-click publication ([#1031](https://github.com/oaslananka/boardreadyops/issues/1031)) ([dd3f41a](https://github.com/oaslananka/boardreadyops/commit/dd3f41a61c034d2162915e4061b42b82a1bf3f3a))
* **cli:** add versioned review publish JSON result ([#941](https://github.com/oaslananka/boardreadyops/issues/941)) ([76d1065](https://github.com/oaslananka/boardreadyops/commit/76d1065720df14eb68e70ca80a2841e6c29a92e3))
* **cloud:** tell someone when a firmware advisory is found ([#812](https://github.com/oaslananka/boardreadyops/issues/812)) ([f4194b7](https://github.com/oaslananka/boardreadyops/commit/f4194b796badfa266a7d0acdea5edd5db03d88c4))
* complete 2026-09-22 assurance hardening program ([#835](https://github.com/oaslananka/boardreadyops/issues/835)) ([2b26d04](https://github.com/oaslananka/boardreadyops/commit/2b26d04c71232ad26f648bbeea103dda0ace9173))
* **core:** protected-release trust evidence prerequisites (draft) ([#1110](https://github.com/oaslananka/boardreadyops/issues/1110)) ([e1f7ffe](https://github.com/oaslananka/boardreadyops/commit/e1f7ffea444ca08d09feac8549739a71b8fc6a9e))
* **data:** add installation-bound export preparation foundation ([#1307](https://github.com/oaslananka/boardreadyops/issues/1307)) ([a637b05](https://github.com/oaslananka/boardreadyops/commit/a637b057f5a385dbd528ac67c5e419378e934492))
* **db:** queue GitHub App uninstall erasure ([#961](https://github.com/oaslananka/boardreadyops/issues/961)) ([903f59f](https://github.com/oaslananka/boardreadyops/commit/903f59fe3f4fe9f4535c1875a808a854f210b646))
* **deliveries:** bind guest archive downloads to persisted evidence ([#1189](https://github.com/oaslananka/boardreadyops/issues/1189)) ([c017a22](https://github.com/oaslananka/boardreadyops/commit/c017a22ab1807375910b0361fcb6ce0ebed3ce1e))
* **deliveries:** remove mandatory external archive URL from guest sharing ([#1190](https://github.com/oaslananka/boardreadyops/issues/1190)) ([cd580c9](https://github.com/oaslananka/boardreadyops/commit/cd580c9d6e44b71ed45992bdbf827c97a5029d69))
* **deliveries:** require explicit owner approval before guest manufacturing sharing ([#1191](https://github.com/oaslananka/boardreadyops/issues/1191)) ([0c0dad4](https://github.com/oaslananka/boardreadyops/commit/0c0dad4948d4431b4c1fa4b2740758bda4db79dd))
* **deploy:** add bounded Coolify production recovery backups ([#1370](https://github.com/oaslananka/boardreadyops/issues/1370)) ([4d7da56](https://github.com/oaslananka/boardreadyops/commit/4d7da56a896cf6653a9d59ae6572eb5ebbca3bb1))
* **deploy:** introduce Coolify single-production stack ([#1367](https://github.com/oaslananka/boardreadyops/issues/1367)) ([ebbaab4](https://github.com/oaslananka/boardreadyops/commit/ebbaab4a5c1fc25a931bba4b0a969c9a1b21ae80))
* **evidence:** add release-to-production graph foundation ([#972](https://github.com/oaslananka/boardreadyops/issues/972)) ([0ebca31](https://github.com/oaslananka/boardreadyops/commit/0ebca317aa83bc549e492cedb476f68460941d31))
* **governance:** audit policy mutations ([#964](https://github.com/oaslananka/boardreadyops/issues/964)) ([f42f8c1](https://github.com/oaslananka/boardreadyops/commit/f42f8c1229fc2987e52469a7dc601481e5945183))
* **governance:** expose effective policy provenance ([#959](https://github.com/oaslananka/boardreadyops/issues/959)) ([2913629](https://github.com/oaslananka/boardreadyops/commit/291362933c467a24f60d0c7deb894445744260e0))
* **governance:** record effective policy when a Review run is ingested ([#1337](https://github.com/oaslananka/boardreadyops/issues/1337)) ([b7d28ea](https://github.com/oaslananka/boardreadyops/commit/b7d28ea5b3cb89380bf701c981d5edc6b85c1f99))
* **impact:** compare verified KiCad object positions by source UUID ([#447](https://github.com/oaslananka/boardreadyops/issues/447)) ([#1244](https://github.com/oaslananka/boardreadyops/issues/1244)) ([d18c71f](https://github.com/oaslananka/boardreadyops/commit/d18c71f2543b64b89e1a5a29f6264436c62cd734))
* ingest source-bound signed manufacturing exports ([#1365](https://github.com/oaslananka/boardreadyops/issues/1365)) ([f7f55b5](https://github.com/oaslananka/boardreadyops/commit/f7f55b58df2a6c6a0cb51feb1a446e88c80eb2b0))
* **kicad:** derive a source-verified PCB footprint inventory ([#447](https://github.com/oaslananka/boardreadyops/issues/447)) ([#1245](https://github.com/oaslananka/boardreadyops/issues/1245)) ([c1ec1a8](https://github.com/oaslananka/boardreadyops/commit/c1ec1a813ed47aaffc28c59cdff00ce746f99ff3))
* **manufacturing:** attest complete Gerber drill BOM and CPL exports ([#1161](https://github.com/oaslananka/boardreadyops/issues/1161)) ([#1238](https://github.com/oaslananka/boardreadyops/issues/1238)) ([c91fe75](https://github.com/oaslananka/boardreadyops/commit/c91fe75264422a4b051f23a91d79f8393933cf1e))
* **manufacturing:** implement footprint mount-type parsing and paste coverage rule ([#784](https://github.com/oaslananka/boardreadyops/issues/784), [#770](https://github.com/oaslananka/boardreadyops/issues/770)) ([#822](https://github.com/oaslananka/boardreadyops/issues/822)) ([10785fa](https://github.com/oaslananka/boardreadyops/commit/10785fa7da30078d9bce91a22f2fdd0c5da19493))
* **manufacturing:** package source-verified KiCad exports into a real ZIP ([#1184](https://github.com/oaslananka/boardreadyops/issues/1184)) ([f2ab797](https://github.com/oaslananka/boardreadyops/commit/f2ab7971a7773d10da66f34775e6607baec4c648))
* **mcp:** add authorized PCB footprint summary to hosted Review tools ([#1380](https://github.com/oaslananka/boardreadyops/issues/1380)) ([2e0b042](https://github.com/oaslananka/boardreadyops/commit/2e0b04217ba8f4d48db3173d2ff289d85a5e4ab9))
* **mcp:** add bounded, tenant-authorized hosted Review findings ([#1252](https://github.com/oaslananka/boardreadyops/issues/1252)) ([bf42d3f](https://github.com/oaslananka/boardreadyops/commit/bf42d3f48028b89258a0e654d714c6aebb1247e4))
* **mcp:** expose authorized current Review evidence metadata ([#1381](https://github.com/oaslananka/boardreadyops/issues/1381)) ([c30282e](https://github.com/oaslananka/boardreadyops/commit/c30282e57a0d2a0360996fae5a829864ba47ab6c))
* **mcp:** guarded remote Review gateway and shared ChatGPT/Claude view ([#1249](https://github.com/oaslananka/boardreadyops/issues/1249)) ([6469661](https://github.com/oaslananka/boardreadyops/commit/6469661ba0730872cc746874ddee8560724d54f3))
* **mcp:** local source-verified footprint summaries for AI agents ([#1247](https://github.com/oaslananka/boardreadyops/issues/1247)) ([199dda9](https://github.com/oaslananka/boardreadyops/commit/199dda9212255d68a642df64c1b376bc5bcfd409))
* **mfg:** add production outcome JSON API ([#960](https://github.com/oaslananka/boardreadyops/issues/960)) ([1debe02](https://github.com/oaslananka/boardreadyops/commit/1debe0293a9c029677b5c14b775fafe00eca56ba))
* **mfg:** add release-linked production outcome foundation ([#954](https://github.com/oaslananka/boardreadyops/issues/954)) ([4a92100](https://github.com/oaslananka/boardreadyops/commit/4a9210073b4217a370fa703bcf6faf4dc95e5e1c))
* **mfg:** add storage-neutral approved vs as-built BOM divergence model ([#999](https://github.com/oaslananka/boardreadyops/issues/999)) ([be79408](https://github.com/oaslananka/boardreadyops/commit/be7940841016d61de59d6b0173cf666e3b2917bc))
* **mfg:** compare release-linked production outcomes ([#955](https://github.com/oaslananka/boardreadyops/issues/955)) ([5477f96](https://github.com/oaslananka/boardreadyops/commit/5477f967a0a402fc73fac43dab4cd1b0e813f32e))
* **mfg:** complete trustworthy release gate validation rules ([#832](https://github.com/oaslananka/boardreadyops/issues/832)) ([f643d0f](https://github.com/oaslananka/boardreadyops/commit/f643d0f1daaeace1807539586bf350a8ca57120c))
* **mfg:** generate and attest reviewed target-repository fabrication outputs ([#1047](https://github.com/oaslananka/boardreadyops/issues/1047)) ([2e058d1](https://github.com/oaslananka/boardreadyops/commit/2e058d1976f132e42ad905e891832792067cb37a))
* **mfg:** import release-linked production outcomes by CSV ([#957](https://github.com/oaslananka/boardreadyops/issues/957)) ([d5ac667](https://github.com/oaslananka/boardreadyops/commit/d5ac6670e493f9fda36d2bedf72edc9415cf04cf))
* **mfg:** measure board-edge clearance from validated Gerber geometry ([#970](https://github.com/oaslananka/boardreadyops/issues/970)) ([2409258](https://github.com/oaslananka/boardreadyops/commit/2409258005f38a1d93b53294810bd4634baf8df0))
* **privacy:** add consistent read-only PostgreSQL transactions ([#1320](https://github.com/oaslananka/boardreadyops/issues/1320)) ([40a4abe](https://github.com/oaslananka/boardreadyops/commit/40a4abe99f9abac15f2cd5dfb1924c438a8432a1))
* **privacy:** add expiring requester-only export metadata previews ([#1317](https://github.com/oaslananka/boardreadyops/issues/1317)) ([01abb4c](https://github.com/oaslananka/boardreadyops/commit/01abb4c1183b0b0104617b87c9a34b2d5cb3a390))
* **privacy:** add repository retention overrides ([#966](https://github.com/oaslananka/boardreadyops/issues/966)) ([ab8a0d1](https://github.com/oaslananka/boardreadyops/commit/ab8a0d1a4663216efb3fd9984599e2e61acb609c))
* **privacy:** add scoped review and audit metadata to consistent export snapshot ([#1324](https://github.com/oaslananka/boardreadyops/issues/1324)) ([8497efd](https://github.com/oaslananka/boardreadyops/commit/8497efd2f85fe7ed455b6fca06c76b1da4b93cec))
* **privacy:** expose requester metadata preview controls ([#1318](https://github.com/oaslananka/boardreadyops/issues/1318)) ([8e037ba](https://github.com/oaslananka/boardreadyops/commit/8e037ba984781c0d3f0085ddd01b05d8d480f2db))
* **privacy:** include authorized review revisions in export metadata ([#1325](https://github.com/oaslananka/boardreadyops/issues/1325)) ([ed7c61b](https://github.com/oaslananka/boardreadyops/commit/ed7c61bcf9cc2db231fa40b7818154bce458a70b))
* **privacy:** persist bounded export preparation manifests without delivery ([#1314](https://github.com/oaslananka/boardreadyops/issues/1314)) ([f11958c](https://github.com/oaslananka/boardreadyops/commit/f11958ceadcc48ae2515d753ddc86563949737d0))
* **privacy:** prepare bounded claim-scoped artifact archives ([#1331](https://github.com/oaslananka/boardreadyops/issues/1331)) ([73abba8](https://github.com/oaslananka/boardreadyops/commit/73abba85d9f210d3eb7c22732bae2022ab94204c))
* **privacy:** prepare bounded claimed run and finding snapshots ([#1319](https://github.com/oaslananka/boardreadyops/issues/1319)) ([9c29e11](https://github.com/oaslananka/boardreadyops/commit/9c29e11082526a6a3d65ce8f4e83d53eca8ca080))
* **privacy:** prepare claim-scoped review metadata snapshots ([#1328](https://github.com/oaslananka/boardreadyops/issues/1328)) ([9d1001d](https://github.com/oaslananka/boardreadyops/commit/9d1001d3d8e0d046b047d10457595f08684933b3))
* **privacy:** prepare claimed metadata slices in one snapshot ([#1321](https://github.com/oaslananka/boardreadyops/issues/1321)) ([a2d814e](https://github.com/oaslananka/boardreadyops/commit/a2d814e77c77d5829f4409d6340174a7d08f785c))
* **privacy:** queue export on GitHub App uninstall ([#969](https://github.com/oaslananka/boardreadyops/issues/969)) ([c89d5fc](https://github.com/oaslananka/boardreadyops/commit/c89d5fc4a100f9a4b3f3d207c149c5641993500f))
* **privacy:** recheck claimed object authority after physical reads ([#1323](https://github.com/oaslananka/boardreadyops/issues/1323)) ([60bbfa7](https://github.com/oaslananka/boardreadyops/commit/60bbfa740bbb6ac8dc16b2987dd0f48fc8263bee))
* **privacy:** surface GitHub App uninstall lifecycle ([#974](https://github.com/oaslananka/boardreadyops/issues/974)) ([002f0d7](https://github.com/oaslananka/boardreadyops/commit/002f0d723e350477bfa8ac7eb84f7d70714e7246))
* **privacy:** verify local managed-object bytes before export assembly ([#1322](https://github.com/oaslananka/boardreadyops/issues/1322)) ([8c4d658](https://github.com/oaslananka/boardreadyops/commit/8c4d6580f7b8946819ab9171aecb6b7a12bcee14))
* **provenance:** add opt-in GitHub-internal offline attestation bundle ([#1125](https://github.com/oaslananka/boardreadyops/issues/1125)) ([3ea9f9d](https://github.com/oaslananka/boardreadyops/commit/3ea9f9d6abcdc94320f6418d6f6ae79b2d35e26f))
* **release:** add readable audit clause record export ([#1310](https://github.com/oaslananka/boardreadyops/issues/1310)) ([7a428dd](https://github.com/oaslananka/boardreadyops/commit/7a428dd52dc710980e173aba781954275540d847))
* **release:** add verifiable hardware release passport v1 ([#448](https://github.com/oaslananka/boardreadyops/issues/448)) ([#827](https://github.com/oaslananka/boardreadyops/issues/827)) ([ca84ca7](https://github.com/oaslananka/boardreadyops/commit/ca84ca703ec304501a878c3c0538ad934500a0a5))
* **release:** align generated inventory with source fingerprint ([#991](https://github.com/oaslananka/boardreadyops/issues/991)) ([c145599](https://github.com/oaslananka/boardreadyops/commit/c145599963a56059ee57a1133a2da2e0092b3c35))
* **release:** gate signed source-bound manufacturing exports with opt-in strict policy ([#1049](https://github.com/oaslananka/boardreadyops/issues/1049)) ([cab1ddb](https://github.com/oaslananka/boardreadyops/commit/cab1ddb6d0e0fbab555f39fadbb0ae8a68b98b14))
* **release:** project passport records by supplied audit clauses ([#757](https://github.com/oaslananka/boardreadyops/issues/757)) ([#1006](https://github.com/oaslananka/boardreadyops/issues/1006)) ([bf853e9](https://github.com/oaslananka/boardreadyops/commit/bf853e92dc9c1fbb3dcc921d779bfd3f2ff6369c))
* **release:** verify signed manufacturing export evidence without GA elevation ([#1046](https://github.com/oaslananka/boardreadyops/issues/1046)) ([60cc0e9](https://github.com/oaslananka/boardreadyops/commit/60cc0e9cdebb6e243df1ed85696b4a72aa636cdd))
* **report:** say that the SBOM's firmware scope is the repository, not a board ([#814](https://github.com/oaslananka/boardreadyops/issues/814)) ([7e2e373](https://github.com/oaslananka/boardreadyops/commit/7e2e373b80c1bb9699fa868e4e0c169dc39634cb)), closes [#798](https://github.com/oaslananka/boardreadyops/issues/798)
* **review:** compare persisted visual evidence by image digest ([#1343](https://github.com/oaslananka/boardreadyops/issues/1343)) ([34cb281](https://github.com/oaslananka/boardreadyops/commit/34cb281eecc24cb5f63ba19fb3ec4516fe5f97c9))
* **review:** consented source-bound PCB change evidence ([#447](https://github.com/oaslananka/boardreadyops/issues/447) [#1161](https://github.com/oaslananka/boardreadyops/issues/1161)) ([#1246](https://github.com/oaslananka/boardreadyops/issues/1246)) ([de08bae](https://github.com/oaslananka/boardreadyops/commit/de08bae5137db68f412c3c4bb3b361afba43eb61))
* **review:** place verified native KiCad DRC source-object markers ([#1172](https://github.com/oaslananka/boardreadyops/issues/1172)) ([52a471a](https://github.com/oaslananka/boardreadyops/commit/52a471adc3ab354e7f80bb7afd8ac63519fb72e0))
* **review:** render real KiCad PCB and schematic SVG instead of synthetic summaries ([#1136](https://github.com/oaslananka/boardreadyops/issues/1136)) ([4d3b6a1](https://github.com/oaslananka/boardreadyops/commit/4d3b6a1866f137646224dfaf76cad735d9f28305))
* **runner:** attach signed provenance receipt to KiCad draft ZIP ([#1193](https://github.com/oaslananka/boardreadyops/issues/1193)) ([2329b70](https://github.com/oaslananka/boardreadyops/commit/2329b70d3b536d6b034d3c6c84c3c19aaec31d1c))
* **runner:** customer-managed local artifact handoff ([#1117](https://github.com/oaslananka/boardreadyops/issues/1117)) ([934b8fb](https://github.com/oaslananka/boardreadyops/commit/934b8fbd0a3f79fd3bffaaa9fbf828b68596a383))
* **runner:** opt-in cloud upload of source-verified manufacturing drafts ([#1185](https://github.com/oaslananka/boardreadyops/issues/1185)) ([75311d0](https://github.com/oaslananka/boardreadyops/commit/75311d0c25ff5719dcabeb60a829a379ee7662ec))
* **security:** expose owner-only read-only draft provenance status ([#1200](https://github.com/oaslananka/boardreadyops/issues/1200)) ([036a948](https://github.com/oaslananka/boardreadyops/commit/036a94855da0c5d1cd2ca43bf8d6cb4f5d815f7c))
* **security:** verify signed draft receipts against stored artifacts ([#1198](https://github.com/oaslananka/boardreadyops/issues/1198)) ([2dc4aee](https://github.com/oaslananka/boardreadyops/commit/2dc4aeef523a7a15e2db4236c3d64ba9aec2643a))
* **storage:** execute artifact retention expiry ([#956](https://github.com/oaslananka/boardreadyops/issues/956)) ([0d094cc](https://github.com/oaslananka/boardreadyops/commit/0d094cc22439cb8d8790ac5f725b5b20959c662a))
* **ux:** bring Zaptrace's visual engineering review workflow to BoardReadyOps ([#1135](https://github.com/oaslananka/boardreadyops/issues/1135)) ([8e881e1](https://github.com/oaslananka/boardreadyops/commit/8e881e1e353610805c6382bd5a1e3684bb1b847b))
* **ux:** give PCB and schematic evidence an immersive review workspace ([#1161](https://github.com/oaslananka/boardreadyops/issues/1161)) ([#1243](https://github.com/oaslananka/boardreadyops/issues/1243)) ([66d3143](https://github.com/oaslananka/boardreadyops/commit/66d3143401623d585376f10b12ee26bbce6dec33))
* **ux:** inspect published PCB and schematic on run details ([#1138](https://github.com/oaslananka/boardreadyops/issues/1138)) ([556a3dd](https://github.com/oaslananka/boardreadyops/commit/556a3dd44f8bc289f07b3414080859389916c63a))
* **ux:** make Hardware Reviews a decision-first workspace ([#1161](https://github.com/oaslananka/boardreadyops/issues/1161)) ([#1239](https://github.com/oaslananka/boardreadyops/issues/1239)) ([58dee66](https://github.com/oaslananka/boardreadyops/commit/58dee665fcb954bd2475c73f8fbcb7956f9826b8))
* **ux:** make My Work a decision-first queue without raw UUIDs ([#1161](https://github.com/oaslananka/boardreadyops/issues/1161)) ([#1242](https://github.com/oaslananka/boardreadyops/issues/1242)) ([1c74a29](https://github.com/oaslananka/boardreadyops/commit/1c74a2939cc1e250c82d17086032f173889aaa1f))
* **ux:** prioritize real hardware work in Dashboard ([#1161](https://github.com/oaslananka/boardreadyops/issues/1161)) ([#1240](https://github.com/oaslananka/boardreadyops/issues/1240)) ([368f60b](https://github.com/oaslananka/boardreadyops/commit/368f60ba44502aa590a7af48ae3abd1d349e7183))
* **ux:** progressive navigation and status-first setup ([#1225](https://github.com/oaslananka/boardreadyops/issues/1225)) ([d4f665a](https://github.com/oaslananka/boardreadyops/commit/d4f665aa429ac18f9ab0b1332296aa6dcfdb332e))
* **ux:** put actionable repository findings first ([#1161](https://github.com/oaslananka/boardreadyops/issues/1161)) ([#1224](https://github.com/oaslananka/boardreadyops/issues/1224)) ([db8bf9e](https://github.com/oaslananka/boardreadyops/commit/db8bf9ea8ab0ff23fbfbf904bf804b694df0a590))
* **ux:** show real PCB and schematic examples before first Review ([#1137](https://github.com/oaslananka/boardreadyops/issues/1137)) ([6e425f0](https://github.com/oaslananka/boardreadyops/commit/6e425f047fad084b8c95cf0e86664253b8e6f6bb))
* **ux:** source-bound preview first and grouped findings ([#1226](https://github.com/oaslananka/boardreadyops/issues/1226)) ([9ee44eb](https://github.com/oaslananka/boardreadyops/commit/9ee44ebed1d4ac50932b9a1183aa5a06e575019c))
* **ux:** start Projects with real GitHub reviews, not demo art ([#1161](https://github.com/oaslananka/boardreadyops/issues/1161) [#446](https://github.com/oaslananka/boardreadyops/issues/446)) ([#1241](https://github.com/oaslananka/boardreadyops/issues/1241)) ([34a5a6a](https://github.com/oaslananka/boardreadyops/commit/34a5a6a518a7c4044de51120a2dbf6f52e4b95aa))
* **web:** add authorized per-board BOM capture timeline ([#1060](https://github.com/oaslananka/boardreadyops/issues/1060)) ([a79102d](https://github.com/oaslananka/boardreadyops/commit/a79102db9056bf3ade896337a0025afc641f8875))
* **web:** exact-commit PCB visual diff for authorized runs ([#1166](https://github.com/oaslananka/boardreadyops/issues/1166)) ([a1857dd](https://github.com/oaslananka/boardreadyops/commit/a1857dd03902e54f2f1a99a745a5e2b6255a073d))
* **web:** explain WARN, policy blockers and hardware changes ([#1341](https://github.com/oaslananka/boardreadyops/issues/1341)) ([877fe2b](https://github.com/oaslananka/boardreadyops/commit/877fe2b8591d45b6bdb165185eb03b3ac30c7705))
* **web:** improve responsive hardware review triage readability ([#1165](https://github.com/oaslananka/boardreadyops/issues/1165)) ([d7da42f](https://github.com/oaslananka/boardreadyops/commit/d7da42f84ce7d97e057a1da90bdf5a0c0cdf4b6b))
* **web:** integrate run findings with PCB and schematic viewer ([#1163](https://github.com/oaslananka/boardreadyops/issues/1163)) ([7e6842c](https://github.com/oaslananka/boardreadyops/commit/7e6842c201002786a31a535e5ad6ee6726148625))
* **web:** make marketing independently deployable without SaaS credentials ([#1340](https://github.com/oaslananka/boardreadyops/issues/1340)) ([e23044f](https://github.com/oaslananka/boardreadyops/commit/e23044f40f53b1776614d911c6f515447277331a))
* **web:** make native review triage focused and provenance-honest ([#1170](https://github.com/oaslananka/boardreadyops/issues/1170)) ([a585ada](https://github.com/oaslananka/boardreadyops/commit/a585ada9fb2a1b2b2de60a87a61a0acfb163b790))
* **web:** show repository-scoped board BOM evidence history ([#1059](https://github.com/oaslananka/boardreadyops/issues/1059)) ([b2683bb](https://github.com/oaslananka/boardreadyops/commit/b2683bb8232968d678bf4daca9d058fefc608c82))
* **web:** show visual-first hardware onboarding before empty workflows ([#1162](https://github.com/oaslananka/boardreadyops/issues/1162)) ([8b94ec8](https://github.com/oaslananka/boardreadyops/commit/8b94ec81c396b717747e45535e82419012e3b82f))


### Bug Fixes

* **a11y:** announce active PCB comparison mode ([#1204](https://github.com/oaslananka/boardreadyops/issues/1204)) ([75a9f17](https://github.com/oaslananka/boardreadyops/commit/75a9f17dc6ea2121d7807ed6ee679c5d56c9c5e2))
* **a11y:** isolate keyboard focus in mobile navigation ([#1205](https://github.com/oaslananka/boardreadyops/issues/1205)) ([e55455f](https://github.com/oaslananka/boardreadyops/commit/e55455f0d7313146d96b5c016c6e53e7e7a2d0e4))
* **api:** accept scoped GitHub repository names from CLI ([#1231](https://github.com/oaslananka/boardreadyops/issues/1231)) ([4744a1c](https://github.com/oaslananka/boardreadyops/commit/4744a1c63cb4bed7f4185e32cfbf5f1ad8574115))
* **backup:** preserve existing dump paths on exclusive-create failure ([#1264](https://github.com/oaslananka/boardreadyops/issues/1264)) ([4f4581e](https://github.com/oaslananka/boardreadyops/commit/4f4581e078e4c9f6ab4d7a5ee5f5b8f2561ea526))
* **billing:** reconcile deferred Stripe events transactionally ([#1023](https://github.com/oaslananka/boardreadyops/issues/1023)) ([5d190ea](https://github.com/oaslananka/boardreadyops/commit/5d190ea4ab2c1126836a311810bc683639589b5f))
* **bom:** correct virtual KiCad symbol sourcing guidance ([#1384](https://github.com/oaslananka/boardreadyops/issues/1384)) ([6e5f201](https://github.com/oaslananka/boardreadyops/commit/6e5f201c6108c1864e5bced155ed5f6292ae0820))
* **bom:** reject all-DNP matching baselines ([#756](https://github.com/oaslananka/boardreadyops/issues/756)) ([#1004](https://github.com/oaslananka/boardreadyops/issues/1004)) ([7286cea](https://github.com/oaslananka/boardreadyops/commit/7286cea0a1ffef95419f532c0265226e1c4a9a52))
* **bom:** require canonical release and batch hash identities ([#756](https://github.com/oaslananka/boardreadyops/issues/756)) ([#1015](https://github.com/oaslananka/boardreadyops/issues/1015)) ([41b500c](https://github.com/oaslananka/boardreadyops/commit/41b500ce0d9dd7637243e5340f6d582fba2a70a8))
* **bom:** respect KiCad exclude-from-BOM symbols in review findings ([#1372](https://github.com/oaslananka/boardreadyops/issues/1372)) ([cff0fa4](https://github.com/oaslananka/boardreadyops/commit/cff0fa45907664d6bb0314132c55c0657c9b7e52))
* **bom:** validate and index documented alternates ([#756](https://github.com/oaslananka/boardreadyops/issues/756)) ([#1012](https://github.com/oaslananka/boardreadyops/issues/1012)) ([6a54cca](https://github.com/oaslananka/boardreadyops/commit/6a54ccacecee899cd1932f3aee283b302b21ba3c))
* **ci:** add bounded cloud repository commissioning ([#910](https://github.com/oaslananka/boardreadyops/issues/910)) ([e957b75](https://github.com/oaslananka/boardreadyops/commit/e957b7521e59802e7f73e614afa88c7672cc358d))
* **ci:** align Mergify governance contract tests with 30-minute timeout ([#1142](https://github.com/oaslananka/boardreadyops/issues/1142)) ([a1588bd](https://github.com/oaslananka/boardreadyops/commit/a1588bd069ab3bc395d13cc09559b576e9c1c435))
* **ci:** allow full CI time in protected Mergify queue ([#1140](https://github.com/oaslananka/boardreadyops/issues/1140)) ([463b4cc](https://github.com/oaslananka/boardreadyops/commit/463b4cc37487c76d427b27545981123192f69024))
* **ci:** bootstrap legacy rollout policy safely ([#911](https://github.com/oaslananka/boardreadyops/issues/911)) ([a68635c](https://github.com/oaslananka/boardreadyops/commit/a68635c92e5bfa517bafb2e99d224c9a6713b5de))
* **ci:** bound runtime image retention after dry-run builds ([#986](https://github.com/oaslananka/boardreadyops/issues/986)) ([3a064aa](https://github.com/oaslananka/boardreadyops/commit/3a064aacc9a561fd90736b62be93dd6229c6a4ce))
* **ci:** bound signed KiCad PPA download inactivity ([#1219](https://github.com/oaslananka/boardreadyops/issues/1219)) ([b80d9b1](https://github.com/oaslananka/boardreadyops/commit/b80d9b1f398e5c96a4ea61c8eee08b86483389a5))
* **ci:** classify type-only mutation targets semantically ([#829](https://github.com/oaslananka/boardreadyops/issues/829)) ([ad11cd7](https://github.com/oaslananka/boardreadyops/commit/ad11cd7e95f7fe9cf9d818e95419b5095d13e9da))
* **ci:** enable Mergify in-place serial queue under strict ruleset ([#1025](https://github.com/oaslananka/boardreadyops/issues/1025)) ([0b05799](https://github.com/oaslananka/boardreadyops/commit/0b05799227abecfe4c5d7857eade4fcb2df1da89))
* **ci:** enforce bounded post-deploy cache and disk evidence ([#983](https://github.com/oaslananka/boardreadyops/issues/983)) ([7cf829f](https://github.com/oaslananka/boardreadyops/commit/7cf829f145b2ec8729d923dbce187eb256a50c61))
* **ci:** expose aggregate deploy disk diagnostics ([#907](https://github.com/oaslananka/boardreadyops/issues/907)) ([8df1080](https://github.com/oaslananka/boardreadyops/commit/8df10802423a6213396bdf9c1223604aabda0578))
* **ci:** follow Compose base-file precedence ([#912](https://github.com/oaslananka/boardreadyops/issues/912)) ([ae184cb](https://github.com/oaslananka/boardreadyops/commit/ae184cb99ea2da0197ff50da23fe488d7515594a))
* **ci:** gate merges on selected cross-platform unit matrix ([#1090](https://github.com/oaslananka/boardreadyops/issues/1090)) ([9f7ecad](https://github.com/oaslananka/boardreadyops/commit/9f7ecadcf414d148e9c158d18f2d22965444c1ac))
* **ci:** harden release-policy mount verification ([#914](https://github.com/oaslananka/boardreadyops/issues/914)) ([621fd85](https://github.com/oaslananka/boardreadyops/commit/621fd85887ef02f29b5ff9a1761fbbd81bd4630c))
* **ci:** make low-space rollback retention selectable ([#908](https://github.com/oaslananka/boardreadyops/issues/908)) ([a642074](https://github.com/oaslananka/boardreadyops/commit/a642074d7a3a86b59d2b637d47a7f29e7b34ed81))
* **ci:** make native CodeQL PR alerts block required security gate ([#1041](https://github.com/oaslananka/boardreadyops/issues/1041)) ([3d91643](https://github.com/oaslananka/boardreadyops/commit/3d916434c5e559d078c2b230e0b2d6d260e9c608))
* **ci:** make required checks report explicit risk routing ([#1030](https://github.com/oaslananka/boardreadyops/issues/1030)) ([bc57ae2](https://github.com/oaslananka/boardreadyops/commit/bc57ae268415df2253d24c5a24de54a6d697c8e4))
* **ci:** persist commissioned release policy across deploys ([#913](https://github.com/oaslananka/boardreadyops/issues/913)) ([430ca08](https://github.com/oaslananka/boardreadyops/commit/430ca087356645c38c07a23c12d414c3dace1989))
* **ci:** pin hosted KiCad 10 runner to Ubuntu 24.04 ([#1348](https://github.com/oaslananka/boardreadyops/issues/1348)) ([ed7a09b](https://github.com/oaslananka/boardreadyops/commit/ed7a09b0bc1b1b9ba8cc735595a50ca5e30bb1fa))
* **ci:** protect running images during runtime retention ([#985](https://github.com/oaslananka/boardreadyops/issues/985)) ([b94a55f](https://github.com/oaslananka/boardreadyops/commit/b94a55ffc93d73e99f9072a18cfcb2a4ae3caf1c))
* **ci:** reclaim build cache before low-disk deploy ([#932](https://github.com/oaslananka/boardreadyops/issues/932)) ([fc026e3](https://github.com/oaslananka/boardreadyops/commit/fc026e36269d8fb626175747f53ef437217c9512))
* **ci:** retire Node 22 and PostgreSQL 16 compatibility lanes ([#1258](https://github.com/oaslananka/boardreadyops/issues/1258)) ([6e283f8](https://github.com/oaslananka/boardreadyops/commit/6e283f8cc60876d725638d1734e218a89704d5b6))
* **ci:** scope OCI fallback strictly to KiCad PPA errors ([#1211](https://github.com/oaslananka/boardreadyops/issues/1211)) ([584a610](https://github.com/oaslananka/boardreadyops/commit/584a610307b61406d6f518a57a241e5b7429f1fc))
* **ci:** scope visual snapshots to web UI changes ([#1121](https://github.com/oaslananka/boardreadyops/issues/1121)) ([55a0287](https://github.com/oaslananka/boardreadyops/commit/55a028763be763c626d83c62e234edb5c5adeec6))
* **ci:** separate domain builds and retire misleading CodSpeed simulation ([#1256](https://github.com/oaslananka/boardreadyops/issues/1256)) ([027a63f](https://github.com/oaslananka/boardreadyops/commit/027a63fde2b07c88898c0063cdc5c104a547b2a0))
* **ci:** unblock cloud deploy with opt-in rollback retention ([#906](https://github.com/oaslananka/boardreadyops/issues/906)) ([6df9326](https://github.com/oaslananka/boardreadyops/commit/6df93265a8870adf1762d91bf8035bc8fee1fc7b))
* **ci:** use Docker ECR Public for pinned PostgreSQL integration images ([#1038](https://github.com/oaslananka/boardreadyops/issues/1038)) ([ffa8887](https://github.com/oaslananka/boardreadyops/commit/ffa8887411e3ae3d8c48a957934571ad28d33fe5))
* **ci:** use official PostgreSQL registry for pinned test images ([#1093](https://github.com/oaslananka/boardreadyops/issues/1093)) ([8a12eb2](https://github.com/oaslananka/boardreadyops/commit/8a12eb2a9290a567e7155dfa509aa2e9abdc4dd4))
* **ci:** use pinned official KiCad 10 CLI image after signed PPA outages ([#1210](https://github.com/oaslananka/boardreadyops/issues/1210)) ([37e46c7](https://github.com/oaslananka/boardreadyops/commit/37e46c74922fe6f5a9c803e4c75a552c14ae797c))
* **ci:** verify security headers after production deploy ([#933](https://github.com/oaslananka/boardreadyops/issues/933)) ([7c66f7a](https://github.com/oaslananka/boardreadyops/commit/7c66f7a740476e833458fc96dac93f0edf12d241))
* **cloud:** bind observed tool versions to accepted signed runs ([#1053](https://github.com/oaslananka/boardreadyops/issues/1053)) ([5ebad8f](https://github.com/oaslananka/boardreadyops/commit/5ebad8f98df777674906c0376a919d8767d17c0a))
* **cloud:** bind runner claim response to generated lease identity ([#1099](https://github.com/oaslananka/boardreadyops/issues/1099)) ([a105eea](https://github.com/oaslananka/boardreadyops/commit/a105eea50322a9360e390c51c7f6fd4e5654c768))
* **cloud:** fail safe when PR source repository is unknown ([#1097](https://github.com/oaslananka/boardreadyops/issues/1097)) ([9e69033](https://github.com/oaslananka/boardreadyops/commit/9e690331b851224e8ebf0685e99b7d5cbebe93dd))
* **cloud:** name the repository in an advisory notification, not its UUID ([#815](https://github.com/oaslananka/boardreadyops/issues/815)) ([27f64b6](https://github.com/oaslananka/boardreadyops/commit/27f64b6aa010f1c8580e97bdaf1eb4f113ce5300))
* **cloud:** pin setup workflows to hardened OIDC contract ([#1050](https://github.com/oaslananka/boardreadyops/issues/1050)) ([95423c1](https://github.com/oaslananka/boardreadyops/commit/95423c139958df14695b413bb2c43bb434d11e65))
* **cloud:** prepare reversible policy-file migration without widening permissions ([#1148](https://github.com/oaslananka/boardreadyops/issues/1148)) ([40cfb4b](https://github.com/oaslananka/boardreadyops/commit/40cfb4bc4e7e51db1cc22838fa02527cef00f9f1))
* **cloud:** prepare safe host deploy image pin repair ([#1149](https://github.com/oaslananka/boardreadyops/issues/1149)) ([435220c](https://github.com/oaslananka/boardreadyops/commit/435220cc748676ef0b94cee6d211738ddd090c4f))
* **cloud:** preserve existing files during repository setup ([#1393](https://github.com/oaslananka/boardreadyops/issues/1393)) ([92be027](https://github.com/oaslananka/boardreadyops/commit/92be027443f31930cbb3a85d9f5c8f8bc4d4a759))
* **cloud:** reject invalid TTFUF timing and redact telemetry extras ([#1096](https://github.com/oaslananka/boardreadyops/issues/1096)) ([2d19e5f](https://github.com/oaslananka/boardreadyops/commit/2d19e5f12fc9734feba1e3ba8eb889160322291d))
* **cloud:** reject noncanonical persisted runner trust reasons ([#1098](https://github.com/oaslananka/boardreadyops/issues/1098)) ([c7ebe02](https://github.com/oaslananka/boardreadyops/commit/c7ebe026d6e0398f9211437e361ed74d0ef9e81c))
* **cloud:** repair repository action dispatch path ([#904](https://github.com/oaslananka/boardreadyops/issues/904)) ([f616b53](https://github.com/oaslananka/boardreadyops/commit/f616b53379d241ae9688e625463171c29f731b36))
* **cloud:** rolling v1 OIDC callback compatibility without weakening authorization ([#1151](https://github.com/oaslananka/boardreadyops/issues/1151)) ([46b7c23](https://github.com/oaslananka/boardreadyops/commit/46b7c23f641c9cd8644b3df6c76f3e5af386963e))
* **cloud:** verify repository rollout visibility in both consumers ([#1147](https://github.com/oaslananka/boardreadyops/issues/1147)) ([6da0c1e](https://github.com/oaslananka/boardreadyops/commit/6da0c1e5183b6f66165fd7e391f70b37db4cd99b))
* **compat:** distinguish upstream LTS releases from tested support ([#1371](https://github.com/oaslananka/boardreadyops/issues/1371)) ([2ee29c9](https://github.com/oaslananka/boardreadyops/commit/2ee29c9b0545fc63fc4790a12d87ee06782cc86d))
* **core:** clean runner checkout after invalid mirror setup ([#1105](https://github.com/oaslananka/boardreadyops/issues/1105)) ([a6c8b6b](https://github.com/oaslananka/boardreadyops/commit/a6c8b6b3474185b2013013d06d9e879d7f6a4101))
* **core:** recheck export bytes after attestation verification ([#1113](https://github.com/oaslananka/boardreadyops/issues/1113)) ([7dbd30b](https://github.com/oaslananka/boardreadyops/commit/7dbd30b46b5ac9106ee90db4ecb42eccd52143a5))
* **dashboard:** keep first-run guidance visible with active findings ([#1309](https://github.com/oaslananka/boardreadyops/issues/1309)) ([cbd1dc6](https://github.com/oaslananka/boardreadyops/commit/cbd1dc647438d219f49ad5292b32fbbed56473a9))
* **data:** authorize lifecycle API requests by installation ([#1305](https://github.com/oaslananka/boardreadyops/issues/1305)) ([b83ab8b](https://github.com/oaslananka/boardreadyops/commit/b83ab8b46866556e0e17bc85a5b91a59920d1ae9))
* **data:** clarify export and erasure request lifecycle ([#1304](https://github.com/oaslananka/boardreadyops/issues/1304)) ([c535560](https://github.com/oaslananka/boardreadyops/commit/c535560956a1782f9dfdff9407091a8afc8e477d))
* **data:** honor scoped legal holds for organization erasure ([#1306](https://github.com/oaslananka/boardreadyops/issues/1306)) ([e8c4023](https://github.com/oaslananka/boardreadyops/commit/e8c40234467b313402c056e2797398b3c36e17c9))
* **db:** require accepted runner evidence for readiness and delivery ([#1332](https://github.com/oaslananka/boardreadyops/issues/1332)) ([f9ab7aa](https://github.com/oaslananka/boardreadyops/commit/f9ab7aaf28ea082fe325d754604121088d324b2b))
* **db:** validate persisted runner artifact upload metadata ([#1102](https://github.com/oaslananka/boardreadyops/issues/1102)) ([bda5901](https://github.com/oaslananka/boardreadyops/commit/bda59014a52a039161d51a7433a53eeaa453adcf))
* **deliveries:** distinguish readiness from engineering sign-off ([#1391](https://github.com/oaslananka/boardreadyops/issues/1391)) ([002b7e7](https://github.com/oaslananka/boardreadyops/commit/002b7e7ce92344c57d8d1c90470f8237cb37da48))
* **delivery:** reject unsafe external archive URL schemes ([#1183](https://github.com/oaslananka/boardreadyops/issues/1183)) ([779ac0b](https://github.com/oaslananka/boardreadyops/commit/779ac0bf9557f8113145818f7fd7bf9b37a0def3))
* **delivery:** revalidate manufacturing evidence on guest access ([#1182](https://github.com/oaslananka/boardreadyops/issues/1182)) ([bde7f8d](https://github.com/oaslananka/boardreadyops/commit/bde7f8d67a933326d7fbf94b2350041b4f3a0c04))
* **deploy:** accept Coolify-safe bind source variables ([#1368](https://github.com/oaslananka/boardreadyops/issues/1368)) ([b1e481b](https://github.com/oaslananka/boardreadyops/commit/b1e481bfd7ef4d0321d0e3723ef92e93e9d03b82))
* **deploy:** bound Docker JSON log retention for all services ([#1027](https://github.com/oaslananka/boardreadyops/issues/1027)) ([2e12d99](https://github.com/oaslananka/boardreadyops/commit/2e12d99ec874c1256fb891d63418784609be5ccb))
* **deploy:** copy pnpm patches into web dependency build stage ([#1229](https://github.com/oaslananka/boardreadyops/issues/1229)) ([91fc1c3](https://github.com/oaslananka/boardreadyops/commit/91fc1c39a83fb6f48af8c4dbf1e7654da4a40143))
* **deploy:** honor BuildKit cache reservation floor ([#1223](https://github.com/oaslananka/boardreadyops/issues/1223)) ([b4606d1](https://github.com/oaslananka/boardreadyops/commit/b4606d1ad117bd94c48e7bc2e03eb8a2f3e5e3c0))
* **deploy:** keep the active runtime and one verified rollback ([#1222](https://github.com/oaslananka/boardreadyops/issues/1222)) ([a06f285](https://github.com/oaslananka/boardreadyops/commit/a06f28594efa119296230ac1663f926ea2330b61))
* **deploy:** reject incompatible dispatch inputs before credentials ([#1308](https://github.com/oaslananka/boardreadyops/issues/1308)) ([7d6bc43](https://github.com/oaslananka/boardreadyops/commit/7d6bc4310bf27b604e0204affa134b1287e73f39))
* **deploy:** resolve Docker build context from Coolify project root ([#1369](https://github.com/oaslananka/boardreadyops/issues/1369)) ([1ba8548](https://github.com/oaslananka/boardreadyops/commit/1ba85483245ffa7dad601ac9445afca9fe40c4ea))
* **deploy:** support verified pre-quiesced worker releases ([#1275](https://github.com/oaslananka/boardreadyops/issues/1275)) ([1f16471](https://github.com/oaslananka/boardreadyops/commit/1f16471cfefa182eb3e1ca8edc4ebe607f718f32))
* **deps:** consolidate mature MCP SDK and Zod patches ([#1260](https://github.com/oaslananka/boardreadyops/issues/1260)) ([2f3580b](https://github.com/oaslananka/boardreadyops/commit/2f3580bd24eede57e2411a14eea77febf5259cc5))
* **deps:** keep Mend Renovate central and remove duplicate updater ([#1029](https://github.com/oaslananka/boardreadyops/issues/1029)) ([f8332ff](https://github.com/oaslananka/boardreadyops/commit/f8332ffa8b42a2abc8060de5083a8d2476f45314))
* **deps:** make Renovate baseline repository-local ([#967](https://github.com/oaslananka/boardreadyops/issues/967)) ([17a9fec](https://github.com/oaslananka/boardreadyops/commit/17a9fecc2c80adce413e76478169f6627395b08d))
* **deps:** patch Next Sentry and ip-address advisories ([#1217](https://github.com/oaslananka/boardreadyops/issues/1217)) ([bb3d105](https://github.com/oaslananka/boardreadyops/commit/bb3d10573a9d9e377c298bded88299d0f1980ba4))
* **deps:** patch Vitest 4.1.12 mocker security advisories ([#1213](https://github.com/oaslananka/boardreadyops/issues/1213)) ([f6fd693](https://github.com/oaslananka/boardreadyops/commit/f6fd69317a82c026621873a806d8cebe49455079))
* **deps:** prevent unbounded lockfile maintenance refreshes ([#1043](https://github.com/oaslananka/boardreadyops/issues/1043)) ([238a9f0](https://github.com/oaslananka/boardreadyops/commit/238a9f04ce5fac1fcbd595f6b19783e600a14079))
* **deps:** remediate current security advisories ([#931](https://github.com/oaslananka/boardreadyops/issues/931)) ([e7735e9](https://github.com/oaslananka/boardreadyops/commit/e7735e9a3d172f78347f969cd813e60c6345a95f))
* **deps:** remediate glob and minimatch OSV advisories ([#1316](https://github.com/oaslananka/boardreadyops/issues/1316)) ([3d41509](https://github.com/oaslananka/boardreadyops/commit/3d41509ec34ab4d37694181374f65572d9d9ccca))
* **deps:** remove unpatched dev-only transitive advisories ([#934](https://github.com/oaslananka/boardreadyops/issues/934)) ([6fc0bce](https://github.com/oaslananka/boardreadyops/commit/6fc0bce82642c04c57a123cdf5658eed97caf1f0))
* **deps:** retain digest-only Ubuntu base image rotation ([#1087](https://github.com/oaslananka/boardreadyops/issues/1087)) ([ada17aa](https://github.com/oaslananka/boardreadyops/commit/ada17aaa86ff8a9bebdec0831079b29d3d8187b7))
* **deps:** update verified Node 24 LTS security baseline ([#1255](https://github.com/oaslananka/boardreadyops/issues/1255)) ([1f70e0d](https://github.com/oaslananka/boardreadyops/commit/1f70e0dbbf7e5942ec52c15c4ca7faeffac08495))
* **download:** verify manufacturing archive bytes before serving ([#1188](https://github.com/oaslananka/boardreadyops/issues/1188)) ([b7a0234](https://github.com/oaslananka/boardreadyops/commit/b7a0234b74a76fa270bdc0cc287ba8e2ac967b5d))
* **enterprise:** verify runner artifact digest before upload ([#1111](https://github.com/oaslananka/boardreadyops/issues/1111)) ([c2a9325](https://github.com/oaslananka/boardreadyops/commit/c2a9325134a50da3d9f33c159a6a291ea33ed0e7))
* **evidence:** bind graph source identities to release commit ([#451](https://github.com/oaslananka/boardreadyops/issues/451)) ([#1010](https://github.com/oaslananka/boardreadyops/issues/1010)) ([d006edd](https://github.com/oaslananka/boardreadyops/commit/d006edde459fbb920af9df254c2bb3848f76199f))
* **evidence:** label synthetic isolation proof and preserve GA trust boundary ([#1095](https://github.com/oaslananka/boardreadyops/issues/1095)) ([40a587f](https://github.com/oaslananka/boardreadyops/commit/40a587f59bd065b2fd0a8c32c4d75541c92be4db))
* **evidence:** reject ambiguous evidence graph node identities ([#995](https://github.com/oaslananka/boardreadyops/issues/995)) ([a51f6ab](https://github.com/oaslananka/boardreadyops/commit/a51f6ab44fc3c995927aa4e5282f1960540c8d1f))
* **evidence:** reject dangling graph relationships and non-release roots ([#998](https://github.com/oaslananka/boardreadyops/issues/998)) ([2d4594f](https://github.com/oaslananka/boardreadyops/commit/2d4594f647455de8af41fc19ed946f57c4012f4e))
* **evidence:** reject malformed graph integrity digests ([#451](https://github.com/oaslananka/boardreadyops/issues/451)) ([#1005](https://github.com/oaslananka/boardreadyops/issues/1005)) ([028a1ed](https://github.com/oaslananka/boardreadyops/commit/028a1ed5f24f62f1801ffc620ab87ca39460daac))
* **evidence:** validate evidence graph relationship node roles ([#451](https://github.com/oaslananka/boardreadyops/issues/451)) ([#1001](https://github.com/oaslananka/boardreadyops/issues/1001)) ([1fdd6ab](https://github.com/oaslananka/boardreadyops/commit/1fdd6ab6096529d4885f3041d8e2ca890867ba2a))
* **export:** reject cross-repository Run references in archive preflight ([#44](https://github.com/oaslananka/boardreadyops/issues/44)) ([#1400](https://github.com/oaslananka/boardreadyops/issues/1400)) ([96d40ba](https://github.com/oaslananka/boardreadyops/commit/96d40ba790f2f7a73e9ceeeb58ac40133e68e55f))
* **governance:** detect tightened policy dry-run risks ([#45](https://github.com/oaslananka/boardreadyops/issues/45)) ([#1009](https://github.com/oaslananka/boardreadyops/issues/1009)) ([cfdb9ab](https://github.com/oaslananka/boardreadyops/commit/cfdb9ab0fe221373142f22134a90675115ad7859))
* **governance:** reject cross-tenant policy inheritance ([#45](https://github.com/oaslananka/boardreadyops/issues/45)) ([#1008](https://github.com/oaslananka/boardreadyops/issues/1008)) ([bbbf156](https://github.com/oaslananka/boardreadyops/commit/bbbf156063cb3ff3b993bea7f204f31202279c70))
* **governance:** warn when review policy requirements relax ([#1112](https://github.com/oaslananka/boardreadyops/issues/1112)) ([5a08221](https://github.com/oaslananka/boardreadyops/commit/5a08221818d4c67f75853d737aa70cdd00811c6c))
* **impact:** include finding severity deltas in PR risk ([#1119](https://github.com/oaslananka/boardreadyops/issues/1119)) ([205eece](https://github.com/oaslananka/boardreadyops/commit/205eecea1e6d55afd814aed789746ec2cdbdfdb0))
* **impact:** surface release conclusion changes in PR facts ([#1122](https://github.com/oaslananka/boardreadyops/issues/1122)) ([12fb2f2](https://github.com/oaslananka/boardreadyops/commit/12fb2f29b4557205711cfa06b686f3201f6723d0))
* **kicad:** show verified native DRC source-object markers ([#1232](https://github.com/oaslananka/boardreadyops/issues/1232)) ([58b7c52](https://github.com/oaslananka/boardreadyops/commit/58b7c52107d88d16957886cd13c4ffaffb84a8c4))
* **kicad:** stabilize full-suite flaky specs ([#763](https://github.com/oaslananka/boardreadyops/issues/763)) ([#824](https://github.com/oaslananka/boardreadyops/issues/824)) ([43d653b](https://github.com/oaslananka/boardreadyops/commit/43d653b0fb8ec0b33974c61d01b80631c012d33e))
* **manufacturing:** pin clean reviewed SHA for local export preflight ([#1045](https://github.com/oaslananka/boardreadyops/issues/1045)) ([3fde5e3](https://github.com/oaslananka/boardreadyops/commit/3fde5e33bec1ee65da41f0767521ddc40e6a6566))
* **manufacturing:** reject self-declared approved archive roles at ingestion ([#1192](https://github.com/oaslananka/boardreadyops/issues/1192)) ([c7e1444](https://github.com/oaslananka/boardreadyops/commit/c7e1444758788ae07968896f47247475a3cdeae3))
* **mcp:** enforce OAuth grant revocation before releasing Review facts ([#1382](https://github.com/oaslananka/boardreadyops/issues/1382)) ([caad071](https://github.com/oaslananka/boardreadyops/commit/caad071261c76e62f292c28b10d44453f87979ab))
* **mcp:** isolate opt-in staging issuer and resource identity ([#1283](https://github.com/oaslananka/boardreadyops/issues/1283)) ([765b42c](https://github.com/oaslananka/boardreadyops/commit/765b42cfcc7e0c990a1d61984ae88bf5c567de7d))
* **mcp:** recheck exact Review revision before returning facts ([#1383](https://github.com/oaslananka/boardreadyops/issues/1383)) ([a02786b](https://github.com/oaslananka/boardreadyops/commit/a02786b32e928512a90fe37e27afca0c415c9bf1))
* **mcp:** revalidate live access after reading review findings ([#1281](https://github.com/oaslananka/boardreadyops/issues/1281)) ([d7bf88d](https://github.com/oaslananka/boardreadyops/commit/d7bf88d62d36f252efd1d6166860d372eb736afd))
* **mcp:** revalidate live permission after reading Review facts ([#1282](https://github.com/oaslananka/boardreadyops/issues/1282)) ([3c758d9](https://github.com/oaslananka/boardreadyops/commit/3c758d9bc430825fa3ee1c19fe3eb36113f3aabc))
* **mfg:** accept GitHub CLI signed workflow SAN string ([#1048](https://github.com/oaslananka/boardreadyops/issues/1048)) ([64d0d87](https://github.com/oaslananka/boardreadyops/commit/64d0d87fdc59912ab9fbbf357268fd18f36688ba))
* **onboarding:** display unconfigured repository state for revision zero ([#1385](https://github.com/oaslananka/boardreadyops/issues/1385)) ([ad2b9fa](https://github.com/oaslananka/boardreadyops/commit/ad2b9faadc5ebaee7ad7f220b26816db25e0fac0))
* **onboarding:** distinguish manual files from setup revision ([#446](https://github.com/oaslananka/boardreadyops/issues/446)) ([#1394](https://github.com/oaslananka/boardreadyops/issues/1394)) ([575c751](https://github.com/oaslananka/boardreadyops/commit/575c751c3bc3593ed737fbd7ea0b9855914b3fad))
* **onboarding:** record first published actionable finding once ([#1303](https://github.com/oaslananka/boardreadyops/issues/1303)) ([94e883b](https://github.com/oaslananka/boardreadyops/commit/94e883b105241825240e1a753df076892bd2f79c))
* **onboarding:** require observed commit for verified setup ([#1386](https://github.com/oaslananka/boardreadyops/issues/1386)) ([6726133](https://github.com/oaslananka/boardreadyops/commit/6726133586bdc35daa58bda57c9b6f113a2579f2))
* **policy:** reject missing readiness for required outputs ([#1114](https://github.com/oaslananka/boardreadyops/issues/1114)) ([a9b2ae3](https://github.com/oaslananka/boardreadyops/commit/a9b2ae3046e14277a22bc87438748aa56f5af6db))
* **privacy:** bind direct export requests to their installation ([#1313](https://github.com/oaslananka/boardreadyops/issues/1313)) ([42128cb](https://github.com/oaslananka/boardreadyops/commit/42128cbab999eac2da26422da697ab4eda57e0a9))
* **privacy:** bind hold decision to erasure insert ([#44](https://github.com/oaslananka/boardreadyops/issues/44)) ([#1013](https://github.com/oaslananka/boardreadyops/issues/1013)) ([de8e3ef](https://github.com/oaslananka/boardreadyops/commit/de8e3ef3796cf3c06376a106d7d93f53e7ab95ee))
* **privacy:** scope export status to live installation ([#1315](https://github.com/oaslananka/boardreadyops/issues/1315)) ([0a37fc2](https://github.com/oaslananka/boardreadyops/commit/0a37fc224f6dfe38abf4d99fc2cb3bf3c2a52022))
* **privacy:** validate erasure and hold scope identity ([#44](https://github.com/oaslananka/boardreadyops/issues/44)) ([#1014](https://github.com/oaslananka/boardreadyops/issues/1014)) ([6e79236](https://github.com/oaslananka/boardreadyops/commit/6e7923608135ecf8bb0e6303d9b797edd24dd935))
* **provenance:** restrict signed manufacturing proof to reviewed dispatch branches ([#1091](https://github.com/oaslananka/boardreadyops/issues/1091)) ([ca3a0e8](https://github.com/oaslananka/boardreadyops/commit/ca3a0e8bd0c75b5c9f0ec97073e362070b06cf48))
* **provenance:** revalidate export inventory before signing checksums ([#1123](https://github.com/oaslananka/boardreadyops/issues/1123)) ([7a84edc](https://github.com/oaslananka/boardreadyops/commit/7a84edc00030594207d1fe589bd9862d98fdc414))
* **provenance:** separate source and signer commit identities ([#1364](https://github.com/oaslananka/boardreadyops/issues/1364)) ([bbdfd58](https://github.com/oaslananka/boardreadyops/commit/bbdfd58631d5c8daca1179a10f74b45533903b58))
* **release:** distinguish prepared versions from published artifacts ([#1064](https://github.com/oaslananka/boardreadyops/issues/1064)) ([c2256a8](https://github.com/oaslananka/boardreadyops/commit/c2256a8d3d024ece8b388e2ee2cc850bf5c67ed8))
* **release:** enforce complete first-party export file inventory ([#994](https://github.com/oaslananka/boardreadyops/issues/994)) ([83b44c0](https://github.com/oaslananka/boardreadyops/commit/83b44c0eb8fa566f30d2406871260973f61359c9))
* **release:** fail-closed export inventory verification across platforms ([#990](https://github.com/oaslananka/boardreadyops/issues/990)) ([dcb5984](https://github.com/oaslananka/boardreadyops/commit/dcb59849dbcc494e434d8f29e598e14f30ed0ecb))
* **release:** guard generated output cleanup against unintended data loss ([#997](https://github.com/oaslananka/boardreadyops/issues/997)) ([08a9235](https://github.com/oaslananka/boardreadyops/commit/08a9235fdce4d9ebd441c5ffba70a97056f8ddfd))
* **release:** prevent source symlink swap during fingerprinting ([#771](https://github.com/oaslananka/boardreadyops/issues/771)) ([#1016](https://github.com/oaslananka/boardreadyops/issues/1016)) ([2ac2755](https://github.com/oaslananka/boardreadyops/commit/2ac27557492c62e8fc42dcd37564d8613f9b0693))
* **release:** protect project data against unsafe output cleanup ([#1019](https://github.com/oaslananka/boardreadyops/issues/1019)) ([e5ca1da](https://github.com/oaslananka/boardreadyops/commit/e5ca1da1e2fa9b95a01470674af164e613a6a81d))
* **release:** reject empty KiCad source verification ([#771](https://github.com/oaslananka/boardreadyops/issues/771)) ([#1002](https://github.com/oaslananka/boardreadyops/issues/1002)) ([50840ad](https://github.com/oaslananka/boardreadyops/commit/50840adf0765a6dd10db5dada95a5789a7b9168d))
* **release:** reject malformed artifact inventory before verifying ([#1101](https://github.com/oaslananka/boardreadyops/issues/1101)) ([b6db506](https://github.com/oaslananka/boardreadyops/commit/b6db506a6eb20b740d3fb7cf3e27c450f319f5fb))
* **release:** reject parent symlink swaps in attested subjects ([#1092](https://github.com/oaslananka/boardreadyops/issues/1092)) ([39c8915](https://github.com/oaslananka/boardreadyops/commit/39c8915a8f4f827b3328ffcacfec6ac365db1a68))
* **release:** reject source-hiding directory symlinks ([#771](https://github.com/oaslananka/boardreadyops/issues/771)) ([#1011](https://github.com/oaslananka/boardreadyops/issues/1011)) ([75dded2](https://github.com/oaslananka/boardreadyops/commit/75dded2e4b05f651bdffaf517e2654346ae1abe2))
* **release:** reject symlink swaps while hashing attested subjects ([#1088](https://github.com/oaslananka/boardreadyops/issues/1088)) ([0d7c769](https://github.com/oaslananka/boardreadyops/commit/0d7c769c629ae920ccf6c89b2c6f7acba83b72a1)), closes [#771](https://github.com/oaslananka/boardreadyops/issues/771)
* **release:** reject symlinked KiCad source inputs ([#771](https://github.com/oaslananka/boardreadyops/issues/771)) ([#1007](https://github.com/oaslananka/boardreadyops/issues/1007)) ([10e0df8](https://github.com/oaslananka/boardreadyops/commit/10e0df854b3b37658986f5bcf72b5f1511f9ec19))
* **release:** reject unreadable KiCad source during fingerprinting ([#1000](https://github.com/oaslananka/boardreadyops/issues/1000)) ([bf06dba](https://github.com/oaslananka/boardreadyops/commit/bf06dba40961c4b6902f0a4e6c62bf1cf7b322be))
* **release:** report unlisted evidence files and support strict coverage ([#1100](https://github.com/oaslananka/boardreadyops/issues/1100)) ([7c10c07](https://github.com/oaslananka/boardreadyops/commit/7c10c073e9585e4df596b806f16f4b057789c5f6))
* **release:** verify attested subject identity on macOS ([#1089](https://github.com/oaslananka/boardreadyops/issues/1089)) ([b608b03](https://github.com/oaslananka/boardreadyops/commit/b608b030c55333e98335a2fb2e2f496e88f9f1fe))
* **report:** prevent mixed PR-base and prior-run fabrication comparisons ([#1146](https://github.com/oaslananka/boardreadyops/issues/1146)) ([f8edef0](https://github.com/oaslananka/boardreadyops/commit/f8edef07e605882a4b6f831e38d5419dc3401584))
* **report:** show hardware impact in default GitHub PR comment ([#1145](https://github.com/oaslananka/boardreadyops/issues/1145)) ([022c85a](https://github.com/oaslananka/boardreadyops/commit/022c85aa289d3e44b383fdc705b240c46d442ebe))
* resolve issue [#839](https://github.com/oaslananka/boardreadyops/issues/839) ([#840](https://github.com/oaslananka/boardreadyops/issues/840)) ([bc09198](https://github.com/oaslananka/boardreadyops/commit/bc09198b6c4f475a7e07ca6351f6eee021b9b0d9))
* **retention:** defer held deletion leases before local unlink ([#1068](https://github.com/oaslananka/boardreadyops/issues/1068)) ([7901344](https://github.com/oaslananka/boardreadyops/commit/79013448bde222988ca4a40573a492517e533633))
* **retention:** honor case-insensitive GitHub tenant holds ([#1070](https://github.com/oaslananka/boardreadyops/issues/1070)) ([468973d](https://github.com/oaslananka/boardreadyops/commit/468973df713c642a9f40257372984025332e7489))
* **retention:** honor case-insensitive tenant holds in automatic erasure paths ([#1072](https://github.com/oaslananka/boardreadyops/issues/1072)) ([450d5d3](https://github.com/oaslananka/boardreadyops/commit/450d5d340b0a5ba55adc2708bba4afce17ec480a))
* **retention:** match user-scoped GitHub login holds case-insensitively ([#1073](https://github.com/oaslananka/boardreadyops/issues/1073)) ([afe0eee](https://github.com/oaslananka/boardreadyops/commit/afe0eee545f5bea90402f07595526f63c825fb51))
* **retention:** preserve case-equivalent tenant policies during expiry ([#1076](https://github.com/oaslananka/boardreadyops/issues/1076)) ([7b0c447](https://github.com/oaslananka/boardreadyops/commit/7b0c447bebc17bf22d72eb356de4cb67a875fc72))
* **retention:** verify destructive lease expiry with PostgreSQL clock ([#1071](https://github.com/oaslananka/boardreadyops/issues/1071)) ([8006c79](https://github.com/oaslananka/boardreadyops/commit/8006c7921bdf46365f716f954e8e36108d2b45b6))
* **review:** accurate split-view markers and mobile-first canvas controls ([#1175](https://github.com/oaslananka/boardreadyops/issues/1175)) ([46269cd](https://github.com/oaslananka/boardreadyops/commit/46269cdae9493cd7991d9e360fa608dd4d269d52))
* **review:** align review queue title with current revision ([#1356](https://github.com/oaslananka/boardreadyops/issues/1356)) ([908098e](https://github.com/oaslananka/boardreadyops/commit/908098e1e364c655447dc0445fcc342aab603159))
* **review:** anchor mobile tab a11y labels and update visual-first QA ([#1196](https://github.com/oaslananka/boardreadyops/issues/1196)) ([1de08bd](https://github.com/oaslananka/boardreadyops/commit/1de08bdf92658107948d22af98b65d8fe89e1ff4))
* **review:** clarify legacy virtual BOM findings without rewriting evidence ([#1389](https://github.com/oaslananka/boardreadyops/issues/1389)) ([9c43ada](https://github.com/oaslananka/boardreadyops/commit/9c43adacbfed21d6d87f5a9841b6bf6f622443b1))
* **review:** group overlapping native KiCad source finding markers ([#1174](https://github.com/oaslananka/boardreadyops/issues/1174)) ([d5b5e3b](https://github.com/oaslananka/boardreadyops/commit/d5b5e3b85ae63e02f60789b51cf7d447172e647d))
* **review:** keep filtered finding and canvas selection aligned ([#1297](https://github.com/oaslananka/boardreadyops/issues/1297)) ([39f46f9](https://github.com/oaslananka/boardreadyops/commit/39f46f91bd2dfa6dfed07e432e8504ecf0e263c8))
* **review:** keep grouped native marker highlighted while cycling ([#1312](https://github.com/oaslananka/boardreadyops/issues/1312)) ([ed40113](https://github.com/oaslananka/boardreadyops/commit/ed401139309c828f59723b0f253c124dcd52773f))
* **review:** keep revision comparison modes visible on mobile ([#1388](https://github.com/oaslananka/boardreadyops/issues/1388)) ([7d86501](https://github.com/oaslananka/boardreadyops/commit/7d865011f290152112b392bf25ed741eff2ff432))
* **review:** link exact base evidence and refresh generated revision titles ([#1350](https://github.com/oaslananka/boardreadyops/issues/1350)) ([7f331e3](https://github.com/oaslananka/boardreadyops/commit/7f331e313c7e27a663c450c4b85863b6c0ae29f1))
* **review:** never claim fabrication readiness without signed result ([#1178](https://github.com/oaslananka/boardreadyops/issues/1178)) ([61cb9b3](https://github.com/oaslananka/boardreadyops/commit/61cb9b3b5897b155104703b03e67e8c9711c0e34))
* **review:** render existing generated titles from current revision ([#1353](https://github.com/oaslananka/boardreadyops/issues/1353)) ([0a88c71](https://github.com/oaslananka/boardreadyops/commit/0a88c71defdfd651571e7c6cbc01a53c7558ff47))
* **review:** render jumper-tagged B.Cu with source-bound DRC markers ([#1173](https://github.com/oaslananka/boardreadyops/issues/1173)) ([daf65c9](https://github.com/oaslananka/boardreadyops/commit/daf65c94ad3c661d895c6239df5077d33a7f9ac8))
* **review:** scope published evidence to selected KiCad project ([#1342](https://github.com/oaslananka/boardreadyops/issues/1342)) ([0194d90](https://github.com/oaslananka/boardreadyops/commit/0194d9050edd8efd565d1b26e66531bf8a929f9f))
* **review:** select source-bound snapshot-bearing base revision ([#1274](https://github.com/oaslananka/boardreadyops/issues/1274)) ([4ad9d7a](https://github.com/oaslananka/boardreadyops/commit/4ad9d7a8395678cd033e283a330a27a0f12d739b))
* **review:** show safe creator label in detail metadata ([#1379](https://github.com/oaslananka/boardreadyops/issues/1379)) ([08c1dde](https://github.com/oaslananka/boardreadyops/commit/08c1dde9959e73b2505ed5ab0de0c729f2415fda))
* **review:** truthful two-revision visual diff and source ref ([#1171](https://github.com/oaslananka/boardreadyops/issues/1171)) ([a37bfa8](https://github.com/oaslananka/boardreadyops/commit/a37bfa86d63933ccc7054b25219029e7037f116f))
* **rules:** clarify missing PCB footprint in BOM finding ([#1354](https://github.com/oaslananka/boardreadyops/issues/1354)) ([1f72da0](https://github.com/oaslananka/boardreadyops/commit/1f72da07e26d8462f5cff9465a60ba3cf96aabca))
* **rules:** clean temporary test fixtures ([#975](https://github.com/oaslananka/boardreadyops/issues/975)) ([a52e304](https://github.com/oaslananka/boardreadyops/commit/a52e304a6ad396d8296dd2343f89d4bbb9c424f4))
* **runner:** bound and cancel oversized HTTP responses ([#1298](https://github.com/oaslananka/boardreadyops/issues/1298)) ([cb3c9fc](https://github.com/oaslananka/boardreadyops/commit/cb3c9fc8aadb73e65d5c8f960e954d274ed1e9bd))
* **runner:** cancel Git checkout on shutdown ([#1116](https://github.com/oaslananka/boardreadyops/issues/1116)) ([d8f5c29](https://github.com/oaslananka/boardreadyops/commit/d8f5c29cfe77b35404b96aea2031fcc32b15a747))
* **runner:** fail closed when execution report is missing ([#1115](https://github.com/oaslananka/boardreadyops/issues/1115)) ([9b0e893](https://github.com/oaslananka/boardreadyops/commit/9b0e893be8028ac2a4395575c8b08d2d7b647afb))
* **runner:** isolate temporary generated files without repo gitignore ([#1186](https://github.com/oaslananka/boardreadyops/issues/1186)) ([d272033](https://github.com/oaslananka/boardreadyops/commit/d2720335a34993fe72bcabfebf975cd5ffaa26bd))
* **runner:** preflight local artifact size before buffering ([#1296](https://github.com/oaslananka/boardreadyops/issues/1296)) ([5c7648b](https://github.com/oaslananka/boardreadyops/commit/5c7648b7838d97f2357976850e3580bedf0a46ee))
* **runner:** reject symlink ancestors in retained artifact roots ([#1289](https://github.com/oaslananka/boardreadyops/issues/1289)) ([46f3814](https://github.com/oaslananka/boardreadyops/commit/46f38146e16611d2f34e83cdbf42750105b22040))
* **runner:** reject symlinked identity directory ancestors ([#1290](https://github.com/oaslananka/boardreadyops/issues/1290)) ([b003429](https://github.com/oaslananka/boardreadyops/commit/b0034294a3d87bb3787cb846f7ffbcd154a67314))
* **runner:** reject symlinked paths in local Git mirrors ([#1295](https://github.com/oaslananka/boardreadyops/issues/1295)) ([7c030ae](https://github.com/oaslananka/boardreadyops/commit/7c030ae362ac38ed5e628764afa465468f4bebda))
* **runner:** reject symlinked workspace roots before checkout and crash cleanup ([#1265](https://github.com/oaslananka/boardreadyops/issues/1265)) ([f30d1aa](https://github.com/oaslananka/boardreadyops/commit/f30d1aae2fcb08d15abc125762ca322c23fa0e5b))
* **runner:** reserve customer artifact attempt before handoff ([#1118](https://github.com/oaslananka/boardreadyops/issues/1118)) ([7eb893c](https://github.com/oaslananka/boardreadyops/commit/7eb893c89cff47451673a7b8fa21ddfb51309bd7))
* **runner:** restrict cloud artifact uploads to source workspace ([#1291](https://github.com/oaslananka/boardreadyops/issues/1291)) ([08205e5](https://github.com/oaslananka/boardreadyops/commit/08205e54a4898d85971a9257ddfbb2607342ff38))
* **runs:** restore backward navigation in keyset listing ([#1206](https://github.com/oaslananka/boardreadyops/issues/1206)) ([cb4d60f](https://github.com/oaslananka/boardreadyops/commit/cb4d60f7965560422555e798d63d118beb6e4755))
* **security:** bind Actions OIDC to persisted workflow run ([#1361](https://github.com/oaslananka/boardreadyops/issues/1361)) ([0f55b5a](https://github.com/oaslananka/boardreadyops/commit/0f55b5ae6ddeedbf6106f0851bc83cc7963ff90b))
* **security:** block unbound user export status and intake ([#1326](https://github.com/oaslananka/boardreadyops/issues/1326)) ([ce2861e](https://github.com/oaslananka/boardreadyops/commit/ce2861ec947ac0d77218684194f29fd92328b546))
* **security:** patch audited runtime and transitive dependencies ([#982](https://github.com/oaslananka/boardreadyops/issues/982)) ([a4cfac3](https://github.com/oaslananka/boardreadyops/commit/a4cfac3235f864da4dc8d114f7d53ed896810bc0))
* **security:** patch markdown-it advisory in OSV full scan ([#1195](https://github.com/oaslananka/boardreadyops/issues/1195)) ([a2aea51](https://github.com/oaslananka/boardreadyops/commit/a2aea51e9de6bd9fe1e7324cf59504ac507df21f))
* **security:** patch ten OSV lockfile advisories ([#1227](https://github.com/oaslananka/boardreadyops/issues/1227)) ([f07b231](https://github.com/oaslananka/boardreadyops/commit/f07b231152e96577726a8de31d2009091140c67a))
* **security:** pin bounded BigInt parsing for Action bundle ([#1040](https://github.com/oaslananka/boardreadyops/issues/1040)) ([1c994b9](https://github.com/oaslananka/boardreadyops/commit/1c994b901c8dd1d06efe95aaefa2ea70a853fe9f))
* **security:** reauthorize provenance status before response ([#1221](https://github.com/oaslananka/boardreadyops/issues/1221)) ([29c3a6b](https://github.com/oaslananka/boardreadyops/commit/29c3a6bdba2ced03030d066bfc8c91d0eb8db465))
* **security:** reconcile Dependabot graph and generated CodeQL bundle findings ([#1199](https://github.com/oaslananka/boardreadyops/issues/1199)) ([4ad61cd](https://github.com/oaslananka/boardreadyops/commit/4ad61cdc7e35a015dd4148503c91d20cc52ed9f1))
* **security:** repair OSV full-scan failures in main ([#1194](https://github.com/oaslananka/boardreadyops/issues/1194)) ([c041135](https://github.com/oaslananka/boardreadyops/commit/c04113589780a1ed830fa7b4e18bb1f1cd9db047))
* **security:** require binary-only Semgrep install in CI ([#1160](https://github.com/oaslananka/boardreadyops/issues/1160)) ([6c27fef](https://github.com/oaslananka/boardreadyops/commit/6c27fef119a3d940c265e2311173df624d1fbe45))
* **security:** revalidate draft receipt authority after ZIP verification ([#1220](https://github.com/oaslananka/boardreadyops/issues/1220)) ([fc5db84](https://github.com/oaslananka/boardreadyops/commit/fc5db849b522cd13478e7db894f7a48d2b14d595))
* **security:** revoke disabled private repository run access ([#25](https://github.com/oaslananka/boardreadyops/issues/25)) ([#1397](https://github.com/oaslananka/boardreadyops/issues/1397)) ([f9d8807](https://github.com/oaslananka/boardreadyops/commit/f9d880733e8cdecfaf6277d19abf3bf847ed5276))
* **security:** upgrade pnpm to patched 11.11.0 with integrity pin ([#1032](https://github.com/oaslananka/boardreadyops/issues/1032)) ([bbe2565](https://github.com/oaslananka/boardreadyops/commit/bbe2565669fd2b14db1ac30beb3f8d1001df58b2))
* **storage:** canonicalize artifact snapshot roots across platforms ([#1279](https://github.com/oaslananka/boardreadyops/issues/1279)) ([dc6b4fb](https://github.com/oaslananka/boardreadyops/commit/dc6b4fbbe46098637a54f1f6e6e16e7e05935f88))
* **storage:** fail closed on unreadable unlink fence inventory ([#1277](https://github.com/oaslananka/boardreadyops/issues/1277)) ([395a5ce](https://github.com/oaslananka/boardreadyops/commit/395a5ce44f0002704b60512fcd776909783314af))
* **storage:** fence export-copy reads against physical deletion ([#1336](https://github.com/oaslananka/boardreadyops/issues/1336)) ([009ec0a](https://github.com/oaslananka/boardreadyops/commit/009ec0a10c774316c0bace1d9f77848c3479d433))
* **storage:** log ambiguous artifact upload correlation safely ([#1218](https://github.com/oaslananka/boardreadyops/issues/1218)) ([304dd39](https://github.com/oaslananka/boardreadyops/commit/304dd393b4c387f0b05dcd829691e0ca77bdd810))
* **storage:** preserve artifacts after uncertain upload commit ([#1216](https://github.com/oaslananka/boardreadyops/issues/1216)) ([18b0854](https://github.com/oaslananka/boardreadyops/commit/18b08543f7888b4443e306e0353844412860762b))
* **storage:** share local artifact volume with worker — rollout HOLD ([#1263](https://github.com/oaslananka/boardreadyops/issues/1263)) ([036c63e](https://github.com/oaslananka/boardreadyops/commit/036c63ec9c58d04094f32746e55041d40ee46e91))
* **storage:** use portable signed export artifact keys ([#1378](https://github.com/oaslananka/boardreadyops/issues/1378)) ([1d44c53](https://github.com/oaslananka/boardreadyops/commit/1d44c53c9280745b7551aa0437bd48591eea5390))
* **ui:** upgrade real KiCad preview assets for onboarding ([#1259](https://github.com/oaslananka/boardreadyops/issues/1259)) ([4f27ca6](https://github.com/oaslananka/boardreadyops/commit/4f27ca6e2944049545d19254d7ac20b2c013993b))
* **ux:** align governance screen with actual hosted enforcement ([#1126](https://github.com/oaslananka/boardreadyops/issues/1126)) ([257e59c](https://github.com/oaslananka/boardreadyops/commit/257e59c0d40186f478dd0b0a61f56ad3c0e4800d))
* **ux:** clarify command palette search scope ([#1132](https://github.com/oaslananka/boardreadyops/issues/1132)) ([9904abc](https://github.com/oaslananka/boardreadyops/commit/9904abce5d7cb9c862691a9c055349d55f10fce1))
* **ux:** confirm queued previews and wrap run actions on tablets ([#1127](https://github.com/oaslananka/boardreadyops/issues/1127)) ([ac120b8](https://github.com/oaslananka/boardreadyops/commit/ac120b86711a2b3eddc959cc4cbd7e4c98788ad4))
* **ux:** connect hardware projects to review workflow ([#1161](https://github.com/oaslananka/boardreadyops/issues/1161)) ([#1234](https://github.com/oaslananka/boardreadyops/issues/1234)) ([cd21a2d](https://github.com/oaslananka/boardreadyops/commit/cd21a2dbfeed2096c4d0bbb4484d3b3c0e4219f3))
* **ux:** correct first-install checklist and link empty run design to publishing ([#1267](https://github.com/oaslananka/boardreadyops/issues/1267)) ([2f79bd6](https://github.com/oaslananka/boardreadyops/commit/2f79bd6005aac57a902785ae01b240c7da325ac3))
* **ux:** describe only the hosted-enforced policy layers ([#1141](https://github.com/oaslananka/boardreadyops/issues/1141)) ([0fc2648](https://github.com/oaslananka/boardreadyops/commit/0fc2648807249e14c8cbafa11d16d57f8a2c74df))
* **ux:** distinguish missing readiness score from safe-mode trust ([#1143](https://github.com/oaslananka/boardreadyops/issues/1143)) ([a32c775](https://github.com/oaslananka/boardreadyops/commit/a32c7752202edcf5970f7dc57dd06ed6be72f61d))
* **ux:** distinguish recorded alerts and repository readiness ([#1128](https://github.com/oaslananka/boardreadyops/issues/1128)) ([61b02bd](https://github.com/oaslananka/boardreadyops/commit/61b02bdbf12ea240f6b1c457339b739ef228c7c1))
* **ux:** distinguish run execution from readiness decision ([#1134](https://github.com/oaslananka/boardreadyops/issues/1134)) ([6c1ca8b](https://github.com/oaslananka/boardreadyops/commit/6c1ca8b40a32a6a3bd633a4eeae64531a22c02a1))
* **ux:** explain project workspace versus GitHub repository scope ([#1129](https://github.com/oaslananka/boardreadyops/issues/1129)) ([801faf0](https://github.com/oaslananka/boardreadyops/commit/801faf02b3e6c68c0e09b581fa0a6a745dc3af00))
* **ux:** expose board artwork sooner in mobile Review previews ([#1235](https://github.com/oaslananka/boardreadyops/issues/1235)) ([d418fa6](https://github.com/oaslananka/boardreadyops/commit/d418fa6d46ae26a028cb2269e4d328908c54c4f7))
* **ux:** expose project actions on mobile ([#1131](https://github.com/oaslananka/boardreadyops/issues/1131)) ([9d4bfc9](https://github.com/oaslananka/boardreadyops/commit/9d4bfc95f59cc81714e0795171aac3230ec28dc3))
* **ux:** guide first-use empty states ([#1133](https://github.com/oaslananka/boardreadyops/issues/1133)) ([b91d8e6](https://github.com/oaslananka/boardreadyops/commit/b91d8e6955b84c58968f7ab7101a1bd08b6ca515))
* **ux:** guide verified setup to runs ([#1130](https://github.com/oaslananka/boardreadyops/issues/1130)) ([874dfd8](https://github.com/oaslananka/boardreadyops/commit/874dfd832b31616dc649939769b1186e65da97ca))
* **ux:** label live review policy as current, not historical proof ([#1144](https://github.com/oaslananka/boardreadyops/issues/1144)) ([a4b0c07](https://github.com/oaslananka/boardreadyops/commit/a4b0c0724035e8ac90f6ed30891360c8aeb62190))
* **ux:** paginate source-bound run design findings ([#1270](https://github.com/oaslananka/boardreadyops/issues/1270)) ([6ddfc0a](https://github.com/oaslananka/boardreadyops/commit/6ddfc0a5fe2d8c140aceb868dca23477a1f6d4c6))
* **ux:** reveal board previews earlier in mobile Reviews ([#1233](https://github.com/oaslananka/boardreadyops/issues/1233)) ([77bec4b](https://github.com/oaslananka/boardreadyops/commit/77bec4b33faf0fa9443d4883f2423a3d35073636))
* **ux:** scope PCB canvas shortcuts to focused viewport ([#1271](https://github.com/oaslananka/boardreadyops/issues/1271)) ([0a6762f](https://github.com/oaslananka/boardreadyops/commit/0a6762f22e4c16df4bc16676faedf8899073aa3b))
* **ux:** show selected run finding details inline on mobile ([#1377](https://github.com/oaslananka/boardreadyops/issues/1377)) ([cab8cfe](https://github.com/oaslananka/boardreadyops/commit/cab8cfe2bae74f49b024ae95057f707870cdb5ee))
* **ux:** surface board inspection sooner on mobile ([#1161](https://github.com/oaslananka/boardreadyops/issues/1161)) ([#1230](https://github.com/oaslananka/boardreadyops/issues/1230)) ([20b1b7e](https://github.com/oaslananka/boardreadyops/commit/20b1b7ee6fbe4263cfdafbb4b714d8f7582d5b8c))
* **ux:** use registered rule categories in investigation findings ([#1266](https://github.com/oaslananka/boardreadyops/issues/1266)) ([c6318ee](https://github.com/oaslananka/boardreadyops/commit/c6318ee795cccb2fb4bc200d76213566ea27b4dd))
* **web:** accept fractional KiCad SVG dimensions in published Reviews ([#1167](https://github.com/oaslananka/boardreadyops/issues/1167)) ([5308783](https://github.com/oaslananka/boardreadyops/commit/5308783fac22405370bfab48a2d12829fce8476a))
* **web:** add baseline browser security headers ([#923](https://github.com/oaslananka/boardreadyops/issues/923)) ([c945397](https://github.com/oaslananka/boardreadyops/commit/c945397b1b13c392f1eeaf343b97cea69017fdcb))
* **web:** align product capability claims and setup workflow link ([#1302](https://github.com/oaslananka/boardreadyops/issues/1302)) ([eb20f42](https://github.com/oaslananka/boardreadyops/commit/eb20f4200ed7301433f74bdf001e489f0af53195))
* **web:** allow full Google preview snippets ([#845](https://github.com/oaslananka/boardreadyops/issues/845)) ([d5014e6](https://github.com/oaslananka/boardreadyops/commit/d5014e6176da2497a7b9d9b304bee2a30c8ce642))
* **web:** atomically persist run, findings, snapshots and Review ([#1168](https://github.com/oaslananka/boardreadyops/issues/1168)) ([b1b536b](https://github.com/oaslananka/boardreadyops/commit/b1b536bb141de4500de63c70796c27777b6bc064))
* **web:** avoid clean finding claims for unfinished runs ([#1161](https://github.com/oaslananka/boardreadyops/issues/1161)) ([#1396](https://github.com/oaslananka/boardreadyops/issues/1396)) ([1df0057](https://github.com/oaslananka/boardreadyops/commit/1df0057437d708749c80fc91f0d60f495926fecb))
* **web:** avoid unsupported ingestion default ([#919](https://github.com/oaslananka/boardreadyops/issues/919)) ([932db3b](https://github.com/oaslananka/boardreadyops/commit/932db3b744c818159a3fff15cb1ebb2f91aa210a))
* **web:** bind latest board snapshot source to its run ([#1061](https://github.com/oaslananka/boardreadyops/issues/1061)) ([4f4c4f4](https://github.com/oaslananka/boardreadyops/commit/4f4c4f459cc31ddef4601abf18f1486cdd4b4d1c))
* **web:** categorize repository action recovery ([#937](https://github.com/oaslananka/boardreadyops/issues/937)) ([370a084](https://github.com/oaslananka/boardreadyops/commit/370a084458085601685fda2769c1327c855d79e6))
* **web:** clarify board source mismatch and Review journey ([#1062](https://github.com/oaslananka/boardreadyops/issues/1062)) ([97cefc7](https://github.com/oaslananka/boardreadyops/commit/97cefc7863ae92b7e3ff29e5c6582692e5a6356b))
* **web:** clarify GitHub and CAD workspace entry paths ([#1179](https://github.com/oaslananka/boardreadyops/issues/1179)) ([fcccf49](https://github.com/oaslananka/boardreadyops/commit/fcccf495d3131dcba0f53156ab499725b725abe2))
* **web:** clarify manufacturing delivery trust boundary ([#1333](https://github.com/oaslananka/boardreadyops/issues/1333)) ([36b98d8](https://github.com/oaslananka/boardreadyops/commit/36b98d81479f265b00bd8d2a44f16ad6e9431a60))
* **web:** clarify review and manufacturing delivery entry paths ([#1180](https://github.com/oaslananka/boardreadyops/issues/1180)) ([f23fcb1](https://github.com/oaslananka/boardreadyops/commit/f23fcb1ac297ee214ac2cd9ae714d68174cc9911))
* **web:** clarify skipped KiCad checks as runner setup ([#1347](https://github.com/oaslananka/boardreadyops/issues/1347)) ([fd56e10](https://github.com/oaslananka/boardreadyops/commit/fd56e10c5e11bc4307a03cee5ec50c8cd1fd0f03))
* **web:** collapse duplicate contract setup preset ([#929](https://github.com/oaslananka/boardreadyops/issues/929)) ([7963a49](https://github.com/oaslananka/boardreadyops/commit/7963a49ce9ed2227ef1e98292a5e703b659b1545))
* **web:** connect exact runs to explicit review workflow ([#1054](https://github.com/oaslananka/boardreadyops/issues/1054)) ([d585ec8](https://github.com/oaslananka/boardreadyops/commit/d585ec8f0b1774efe85c62d201153c7276f04f37))
* **web:** constrain Review layer selector on mobile ([#1169](https://github.com/oaslananka/boardreadyops/issues/1169)) ([991a932](https://github.com/oaslananka/boardreadyops/commit/991a93278f4ab60cc99b2e1ba8aa0a7cce86e1b2))
* **web:** contextualize repeated action labels ([#925](https://github.com/oaslananka/boardreadyops/issues/925)) ([31869f4](https://github.com/oaslananka/boardreadyops/commit/31869f4d2411b903b8f9ab1c03b3f1d35b73b872))
* **web:** correct public demo links and readiness retention smoke ([#984](https://github.com/oaslananka/boardreadyops/issues/984)) ([eee445c](https://github.com/oaslananka/boardreadyops/commit/eee445c0bb0a6172288bea3acc1b561d1100d0af))
* **web:** distinguish missing run artifacts from filtered results ([#1360](https://github.com/oaslananka/boardreadyops/issues/1360)) ([5e36dde](https://github.com/oaslananka/boardreadyops/commit/5e36dde6e950d6c9d41c479d9a923ec95547b405))
* **web:** distinguish runner evidence from export attestation ([#1359](https://github.com/oaslananka/boardreadyops/issues/1359)) ([d37a81f](https://github.com/oaslananka/boardreadyops/commit/d37a81f4196cff2ab158dbd7a506b014304d2f18))
* **web:** distinguish unavailable run history from empty runs ([#1395](https://github.com/oaslananka/boardreadyops/issues/1395)) ([c34a2c7](https://github.com/oaslananka/boardreadyops/commit/c34a2c7ebab21db0a426b0bbaad92a5b39443874))
* **web:** enforce destructive confirmation preconditions ([#939](https://github.com/oaslananka/boardreadyops/issues/939)) ([e426102](https://github.com/oaslananka/boardreadyops/commit/e4261029bda83e56267b39ec30400e2e23e8df69))
* **web:** enforce workspace plan before issuing guest links ([#1351](https://github.com/oaslananka/boardreadyops/issues/1351)) ([ee26394](https://github.com/oaslananka/boardreadyops/commit/ee26394be3d7c8848f01a730047acc6241221aae))
* **web:** explain run review release lifecycle ([#935](https://github.com/oaslananka/boardreadyops/issues/935)) ([43c20ed](https://github.com/oaslananka/boardreadyops/commit/43c20ede98fb8643472f09f830e999addaa0986b))
* **web:** expose effective retention lifecycle ([#958](https://github.com/oaslananka/boardreadyops/issues/958)) ([69956cd](https://github.com/oaslananka/boardreadyops/commit/69956cd26b46a9490f2db3e39228065e18d1dded))
* **web:** expose public trust and docs links on mobile ([#1338](https://github.com/oaslananka/boardreadyops/issues/1338)) ([5108c9f](https://github.com/oaslananka/boardreadyops/commit/5108c9fe16376c31b3acc23ea1101ae64bfa2fe4))
* **web:** expose source-attributed first-use hardware previews ([#1329](https://github.com/oaslananka/boardreadyops/issues/1329)) ([04ebd2c](https://github.com/oaslananka/boardreadyops/commit/04ebd2c340638334b3d463a125a0fbe3e5cda180))
* **web:** gate deliveries on validated revisions ([#921](https://github.com/oaslananka/boardreadyops/issues/921)) ([765c9ad](https://github.com/oaslananka/boardreadyops/commit/765c9ad3e98481c24523a22ebb3b19bba0b756d6))
* **web:** hide unavailable guest-link actions for Community workspaces ([#1355](https://github.com/oaslananka/boardreadyops/issues/1355)) ([82404a1](https://github.com/oaslananka/boardreadyops/commit/82404a12988f723a795980c2157b4a7a5479bc80))
* **web:** keep public manufacturing provenance claims evidence-based ([#445](https://github.com/oaslananka/boardreadyops/issues/445)) ([#1017](https://github.com/oaslananka/boardreadyops/issues/1017)) ([508c245](https://github.com/oaslananka/boardreadyops/commit/508c2459071a82901e8003b65ee403f9d2d74381))
* **web:** label delivery links section clearly ([#1358](https://github.com/oaslananka/boardreadyops/issues/1358)) ([eea0e63](https://github.com/oaslananka/boardreadyops/commit/eea0e63dbf24795147df63ba2eebdb609cd093a6))
* **web:** link review to exact source comparison ([#1335](https://github.com/oaslananka/boardreadyops/issues/1335)) ([b009e56](https://github.com/oaslananka/boardreadyops/commit/b009e56bcdcd92b794bdeee2ff3caea4c1da6ffd))
* **web:** live-refresh active run lists without polling completed history ([#25](https://github.com/oaslananka/boardreadyops/issues/25)) ([#1399](https://github.com/oaslananka/boardreadyops/issues/1399)) ([bfaf801](https://github.com/oaslananka/boardreadyops/commit/bfaf8016a7d845b7e1c9a622e00d7fbee5533ca0))
* **web:** make release findings actionable and onboarding claims honest ([#1051](https://github.com/oaslananka/boardreadyops/issues/1051)) ([4638a8b](https://github.com/oaslananka/boardreadyops/commit/4638a8bc4870fbdbfa087918ae783b45b410ee5d))
* **web:** make setup readiness actionable ([#917](https://github.com/oaslananka/boardreadyops/issues/917)) ([1156d98](https://github.com/oaslananka/boardreadyops/commit/1156d983aebd3592b6390f06eada35c934d78304))
* **web:** match run canvas markers by persisted finding fingerprint ([#1164](https://github.com/oaslananka/boardreadyops/issues/1164)) ([97ef7d5](https://github.com/oaslananka/boardreadyops/commit/97ef7d5ff549fecdb6a7832756051523a8c23715))
* **web:** normalize customer-facing plan and status labels ([#940](https://github.com/oaslananka/boardreadyops/issues/940)) ([dea2ddf](https://github.com/oaslananka/boardreadyops/commit/dea2ddf11af5d078acc29af35a075f5c9e1af8e9))
* **web:** persist repository onboarding state ([#915](https://github.com/oaslananka/boardreadyops/issues/915)) ([fca265c](https://github.com/oaslananka/boardreadyops/commit/fca265cc4fe4e25e468f1a7080b50801db2b4441))
* **web:** pin licensed local fonts for deterministic Linux/Windows builds ([#1157](https://github.com/oaslananka/boardreadyops/issues/1157)) ([#1158](https://github.com/oaslananka/boardreadyops/issues/1158)) ([d023b1a](https://github.com/oaslananka/boardreadyops/commit/d023b1a0b32f0146448c9acaeabd5aff8815f960))
* **web:** preserve completed setup probe status across revisions ([#987](https://github.com/oaslananka/boardreadyops/issues/987)) ([dfde549](https://github.com/oaslananka/boardreadyops/commit/dfde549098b95ef96a55114e98785a9648a8a9fd))
* **web:** preserve full-page OAuth entry from first-look CTA ([#1177](https://github.com/oaslananka/boardreadyops/issues/1177)) ([cf28186](https://github.com/oaslananka/boardreadyops/commit/cf28186505754935ff637b3f7a8875d579a8a30c))
* **web:** prevent manual Review runs from passing with blockers ([#1349](https://github.com/oaslananka/boardreadyops/issues/1349)) ([bf4106e](https://github.com/oaslananka/boardreadyops/commit/bf4106e424c55f043bea6add2cec9ff7ea661f8c))
* **web:** provide diagnostic-specific finding remediation ([#1057](https://github.com/oaslananka/boardreadyops/issues/1057)) ([76616b2](https://github.com/oaslananka/boardreadyops/commit/76616b2c4f2accdc01361f3e88b128156a3dfaa9))
* **web:** publish verified public PASS and BLOCK PR demos ([#445](https://github.com/oaslananka/boardreadyops/issues/445)) ([#1339](https://github.com/oaslananka/boardreadyops/issues/1339)) ([85c4954](https://github.com/oaslananka/boardreadyops/commit/85c495446fcbea45d5660d0667530c6a3a4f2d8a))
* **web:** reject oversized Stripe and runner callback bodies ([#1020](https://github.com/oaslananka/boardreadyops/issues/1020)) ([4fa426a](https://github.com/oaslananka/boardreadyops/commit/4fa426abe463449c45720f2a7aaafc5427be8d01))
* **web:** remediate UI/UX audit findings, contrast and responsive layout ([#1392](https://github.com/oaslananka/boardreadyops/issues/1392)) ([fdde7ab](https://github.com/oaslananka/boardreadyops/commit/fdde7ab0a4589113da577706b96d99a569f33b98))
* **web:** route Workspace settings to access settings ([#924](https://github.com/oaslananka/boardreadyops/issues/924)) ([a80146a](https://github.com/oaslananka/boardreadyops/commit/a80146a7f5ccac5c8ddf43ffa58862b38c323f9d))
* **web:** scope board evidence and review readiness truthfully ([#1058](https://github.com/oaslananka/boardreadyops/issues/1058)) ([1af87bb](https://github.com/oaslananka/boardreadyops/commit/1af87bbe64d0f96ffbb383652649735de7329ff2))
* **web:** separate board source warning elements for accessibility ([#1063](https://github.com/oaslananka/boardreadyops/issues/1063)) ([821aa5a](https://github.com/oaslananka/boardreadyops/commit/821aa5a37492f0fbee04ab383bbc0a0dc71e0d29))
* **web:** separate unavailable uploads from paid entitlements ([#1056](https://github.com/oaslananka/boardreadyops/issues/1056)) ([95a2f93](https://github.com/oaslananka/boardreadyops/commit/95a2f937887dfe0ad9d4646491342e34ada35dd7))
* **web:** show source-derived review example at first-run entry ([#1176](https://github.com/oaslananka/boardreadyops/issues/1176)) ([09b06bc](https://github.com/oaslananka/boardreadyops/commit/09b06bcf289d1460e1091d37fccd01fa9e12e9e6))
* **web:** show visual onboarding for unlinked projects ([#1334](https://github.com/oaslananka/boardreadyops/issues/1334)) ([b3fbfd7](https://github.com/oaslananka/boardreadyops/commit/b3fbfd7539823b4d55c56450f4e3e5247b34f0f4))
* **web:** surface next actions and clarify dashboard inventory ([#1052](https://github.com/oaslananka/boardreadyops/issues/1052)) ([9d8d209](https://github.com/oaslananka/boardreadyops/commit/9d8d209b85638c18fc3745807f851ba812b45917))
* **web:** verify workspace member identities ([#918](https://github.com/oaslananka/boardreadyops/issues/918)) ([d203dcf](https://github.com/oaslananka/boardreadyops/commit/d203dcfdb26f0ef4347df01f4e9bbe8718e260e4))

## [1.69.0](https://github.com/oaslananka/boardreadyops/compare/v1.68.3...v1.69.0) (2026-10-19)


### Features

* **audit:** export reviewer-mapped passport records without compliance claims ([#1066](https://github.com/oaslananka/boardreadyops/issues/1066)) ([30ce470](https://github.com/oaslananka/boardreadyops/commit/30ce470c676a9cc7da1774268944f36e16892159))
* **bom:** acknowledge supply findings ([#949](https://github.com/oaslananka/boardreadyops/issues/949)) ([eaf4c7e](https://github.com/oaslananka/boardreadyops/commit/eaf4c7e00d80c6bc5ba73652f0210d1ea67ccf51))
* **bom:** add tenant-scoped component observation cache ([#944](https://github.com/oaslananka/boardreadyops/issues/944)) ([93be112](https://github.com/oaslananka/boardreadyops/commit/93be1124b1657fbb1e25b2d62f69903c92902799))
* **bom:** add time-bound supply alert suppressions ([#950](https://github.com/oaslananka/boardreadyops/issues/950)) ([da5255f](https://github.com/oaslananka/boardreadyops/commit/da5255f287a2e77543a725091e0846bea28ffa95))
* **bom:** explain supply policy impact ([#953](https://github.com/oaslananka/boardreadyops/issues/953)) ([827525f](https://github.com/oaslananka/boardreadyops/commit/827525fe5b392d6f1343747b2ba75bb24f1d8acc))
* **bom:** normalize compliance supply risk ([#952](https://github.com/oaslananka/boardreadyops/issues/952)) ([06d3d36](https://github.com/oaslananka/boardreadyops/commit/06d3d3628ecf47f2dd78a47e3aaece1496ffc7d1))
* **bom:** normalize stocked supplier count ([#946](https://github.com/oaslananka/boardreadyops/issues/946)) ([1975e14](https://github.com/oaslananka/boardreadyops/commit/1975e1487ad04430eb1d2c39185765a4a3e238a4))
* **bom:** normalize supplier alternate parts ([#951](https://github.com/oaslananka/boardreadyops/issues/951)) ([527d119](https://github.com/oaslananka/boardreadyops/commit/527d11963e7867fd2c3a1a18d8bf5bbc0ed8f6ca))
* **bom:** normalize supply availability signals ([#943](https://github.com/oaslananka/boardreadyops/issues/943)) ([71de654](https://github.com/oaslananka/boardreadyops/commit/71de654f55268026b0d1ac9f8ef403f3e5baaf84))
* **bom:** preserve supply finding provenance ([#942](https://github.com/oaslananka/boardreadyops/issues/942)) ([5e56789](https://github.com/oaslananka/boardreadyops/commit/5e56789c79a48de089e638cc37ad093a26bad27e))
* **bom:** raise zero-stock supply findings ([#947](https://github.com/oaslananka/boardreadyops/issues/947)) ([9a2829e](https://github.com/oaslananka/boardreadyops/commit/9a2829e3f3996a2d3ebc6440e8c959632743f858))
* **bom:** report affected release runs ([#945](https://github.com/oaslananka/boardreadyops/issues/945)) ([d024a98](https://github.com/oaslananka/boardreadyops/commit/d024a98870f9e70c8fefa477c09e251a2915632f))
* **ci:** daily release preparation and explicit one-click publication ([#1031](https://github.com/oaslananka/boardreadyops/issues/1031)) ([dd3f41a](https://github.com/oaslananka/boardreadyops/commit/dd3f41a61c034d2162915e4061b42b82a1bf3f3a))
* **cli:** add versioned review publish JSON result ([#941](https://github.com/oaslananka/boardreadyops/issues/941)) ([76d1065](https://github.com/oaslananka/boardreadyops/commit/76d1065720df14eb68e70ca80a2841e6c29a92e3))
* **core:** protected-release trust evidence prerequisites (draft) ([#1110](https://github.com/oaslananka/boardreadyops/issues/1110)) ([e1f7ffe](https://github.com/oaslananka/boardreadyops/commit/e1f7ffea444ca08d09feac8549739a71b8fc6a9e))
* **db:** queue GitHub App uninstall erasure ([#961](https://github.com/oaslananka/boardreadyops/issues/961)) ([903f59f](https://github.com/oaslananka/boardreadyops/commit/903f59fe3f4fe9f4535c1875a808a854f210b646))
* **evidence:** add release-to-production graph foundation ([#972](https://github.com/oaslananka/boardreadyops/issues/972)) ([0ebca31](https://github.com/oaslananka/boardreadyops/commit/0ebca317aa83bc549e492cedb476f68460941d31))
* **governance:** audit policy mutations ([#964](https://github.com/oaslananka/boardreadyops/issues/964)) ([f42f8c1](https://github.com/oaslananka/boardreadyops/commit/f42f8c1229fc2987e52469a7dc601481e5945183))
* **governance:** expose effective policy provenance ([#959](https://github.com/oaslananka/boardreadyops/issues/959)) ([2913629](https://github.com/oaslananka/boardreadyops/commit/291362933c467a24f60d0c7deb894445744260e0))
* **mfg:** add production outcome JSON API ([#960](https://github.com/oaslananka/boardreadyops/issues/960)) ([1debe02](https://github.com/oaslananka/boardreadyops/commit/1debe0293a9c029677b5c14b775fafe00eca56ba))
* **mfg:** add release-linked production outcome foundation ([#954](https://github.com/oaslananka/boardreadyops/issues/954)) ([4a92100](https://github.com/oaslananka/boardreadyops/commit/4a9210073b4217a370fa703bcf6faf4dc95e5e1c))
* **mfg:** add storage-neutral approved vs as-built BOM divergence model ([#999](https://github.com/oaslananka/boardreadyops/issues/999)) ([be79408](https://github.com/oaslananka/boardreadyops/commit/be7940841016d61de59d6b0173cf666e3b2917bc))
* **mfg:** compare release-linked production outcomes ([#955](https://github.com/oaslananka/boardreadyops/issues/955)) ([5477f96](https://github.com/oaslananka/boardreadyops/commit/5477f967a0a402fc73fac43dab4cd1b0e813f32e))
* **mfg:** generate and attest reviewed target-repository fabrication outputs ([#1047](https://github.com/oaslananka/boardreadyops/issues/1047)) ([2e058d1](https://github.com/oaslananka/boardreadyops/commit/2e058d1976f132e42ad905e891832792067cb37a))
* **mfg:** import release-linked production outcomes by CSV ([#957](https://github.com/oaslananka/boardreadyops/issues/957)) ([d5ac667](https://github.com/oaslananka/boardreadyops/commit/d5ac6670e493f9fda36d2bedf72edc9415cf04cf))
* **mfg:** measure board-edge clearance from validated Gerber geometry ([#970](https://github.com/oaslananka/boardreadyops/issues/970)) ([2409258](https://github.com/oaslananka/boardreadyops/commit/2409258005f38a1d93b53294810bd4634baf8df0))
* **privacy:** add repository retention overrides ([#966](https://github.com/oaslananka/boardreadyops/issues/966)) ([ab8a0d1](https://github.com/oaslananka/boardreadyops/commit/ab8a0d1a4663216efb3fd9984599e2e61acb609c))
* **privacy:** queue export on GitHub App uninstall ([#969](https://github.com/oaslananka/boardreadyops/issues/969)) ([c89d5fc](https://github.com/oaslananka/boardreadyops/commit/c89d5fc4a100f9a4b3f3d207c149c5641993500f))
* **privacy:** surface GitHub App uninstall lifecycle ([#974](https://github.com/oaslananka/boardreadyops/issues/974)) ([002f0d7](https://github.com/oaslananka/boardreadyops/commit/002f0d723e350477bfa8ac7eb84f7d70714e7246))
* **provenance:** add opt-in GitHub-internal offline attestation bundle ([#1125](https://github.com/oaslananka/boardreadyops/issues/1125)) ([3ea9f9d](https://github.com/oaslananka/boardreadyops/commit/3ea9f9d6abcdc94320f6418d6f6ae79b2d35e26f))
* **release:** align generated inventory with source fingerprint ([#991](https://github.com/oaslananka/boardreadyops/issues/991)) ([c145599](https://github.com/oaslananka/boardreadyops/commit/c145599963a56059ee57a1133a2da2e0092b3c35))
* **release:** gate signed source-bound manufacturing exports with opt-in strict policy ([#1049](https://github.com/oaslananka/boardreadyops/issues/1049)) ([cab1ddb](https://github.com/oaslananka/boardreadyops/commit/cab1ddb6d0e0fbab555f39fadbb0ae8a68b98b14))
* **release:** project passport records by supplied audit clauses ([#757](https://github.com/oaslananka/boardreadyops/issues/757)) ([#1006](https://github.com/oaslananka/boardreadyops/issues/1006)) ([bf853e9](https://github.com/oaslananka/boardreadyops/commit/bf853e92dc9c1fbb3dcc921d779bfd3f2ff6369c))
* **release:** verify signed manufacturing export evidence without GA elevation ([#1046](https://github.com/oaslananka/boardreadyops/issues/1046)) ([60cc0e9](https://github.com/oaslananka/boardreadyops/commit/60cc0e9cdebb6e243df1ed85696b4a72aa636cdd))
* **review:** render real KiCad PCB and schematic SVG instead of synthetic summaries ([#1136](https://github.com/oaslananka/boardreadyops/issues/1136)) ([4d3b6a1](https://github.com/oaslananka/boardreadyops/commit/4d3b6a1866f137646224dfaf76cad735d9f28305))
* **runner:** customer-managed local artifact handoff ([#1117](https://github.com/oaslananka/boardreadyops/issues/1117)) ([934b8fb](https://github.com/oaslananka/boardreadyops/commit/934b8fbd0a3f79fd3bffaaa9fbf828b68596a383))
* **storage:** execute artifact retention expiry ([#956](https://github.com/oaslananka/boardreadyops/issues/956)) ([0d094cc](https://github.com/oaslananka/boardreadyops/commit/0d094cc22439cb8d8790ac5f725b5b20959c662a))
* **ux:** bring Zaptrace's visual engineering review workflow to BoardReadyOps ([#1135](https://github.com/oaslananka/boardreadyops/issues/1135)) ([8e881e1](https://github.com/oaslananka/boardreadyops/commit/8e881e1e353610805c6382bd5a1e3684bb1b847b))
* **ux:** inspect published PCB and schematic on run details ([#1138](https://github.com/oaslananka/boardreadyops/issues/1138)) ([556a3dd](https://github.com/oaslananka/boardreadyops/commit/556a3dd44f8bc289f07b3414080859389916c63a))
* **ux:** show real PCB and schematic examples before first Review ([#1137](https://github.com/oaslananka/boardreadyops/issues/1137)) ([6e425f0](https://github.com/oaslananka/boardreadyops/commit/6e425f047fad084b8c95cf0e86664253b8e6f6bb))
* **web:** add authorized per-board BOM capture timeline ([#1060](https://github.com/oaslananka/boardreadyops/issues/1060)) ([a79102d](https://github.com/oaslananka/boardreadyops/commit/a79102db9056bf3ade896337a0025afc641f8875))
* **web:** show repository-scoped board BOM evidence history ([#1059](https://github.com/oaslananka/boardreadyops/issues/1059)) ([b2683bb](https://github.com/oaslananka/boardreadyops/commit/b2683bb8232968d678bf4daca9d058fefc608c82))


### Bug Fixes

* **bom:** reject all-DNP matching baselines ([#756](https://github.com/oaslananka/boardreadyops/issues/756)) ([#1004](https://github.com/oaslananka/boardreadyops/issues/1004)) ([7286cea](https://github.com/oaslananka/boardreadyops/commit/7286cea0a1ffef95419f532c0265226e1c4a9a52))
* **bom:** require canonical release and batch hash identities ([#756](https://github.com/oaslananka/boardreadyops/issues/756)) ([#1015](https://github.com/oaslananka/boardreadyops/issues/1015)) ([41b500c](https://github.com/oaslananka/boardreadyops/commit/41b500ce0d9dd7637243e5340f6d582fba2a70a8))
* **bom:** validate and index documented alternates ([#756](https://github.com/oaslananka/boardreadyops/issues/756)) ([#1012](https://github.com/oaslananka/boardreadyops/issues/1012)) ([6a54cca](https://github.com/oaslananka/boardreadyops/commit/6a54ccacecee899cd1932f3aee283b302b21ba3c))
* **ci:** align Mergify governance contract tests with 30-minute timeout ([#1142](https://github.com/oaslananka/boardreadyops/issues/1142)) ([a1588bd](https://github.com/oaslananka/boardreadyops/commit/a1588bd069ab3bc395d13cc09559b576e9c1c435))
* **ci:** allow full CI time in protected Mergify queue ([#1140](https://github.com/oaslananka/boardreadyops/issues/1140)) ([463b4cc](https://github.com/oaslananka/boardreadyops/commit/463b4cc37487c76d427b27545981123192f69024))
* **ci:** bound runtime image retention after dry-run builds ([#986](https://github.com/oaslananka/boardreadyops/issues/986)) ([3a064aa](https://github.com/oaslananka/boardreadyops/commit/3a064aacc9a561fd90736b62be93dd6229c6a4ce))
* **ci:** enable Mergify in-place serial queue under strict ruleset ([#1025](https://github.com/oaslananka/boardreadyops/issues/1025)) ([0b05799](https://github.com/oaslananka/boardreadyops/commit/0b05799227abecfe4c5d7857eade4fcb2df1da89))
* **ci:** enforce bounded post-deploy cache and disk evidence ([#983](https://github.com/oaslananka/boardreadyops/issues/983)) ([7cf829f](https://github.com/oaslananka/boardreadyops/commit/7cf829f145b2ec8729d923dbce187eb256a50c61))
* **ci:** gate merges on selected cross-platform unit matrix ([#1090](https://github.com/oaslananka/boardreadyops/issues/1090)) ([9f7ecad](https://github.com/oaslananka/boardreadyops/commit/9f7ecadcf414d148e9c158d18f2d22965444c1ac))
* **ci:** make native CodeQL PR alerts block required security gate ([#1041](https://github.com/oaslananka/boardreadyops/issues/1041)) ([3d91643](https://github.com/oaslananka/boardreadyops/commit/3d916434c5e559d078c2b230e0b2d6d260e9c608))
* **ci:** make required checks report explicit risk routing ([#1030](https://github.com/oaslananka/boardreadyops/issues/1030)) ([bc57ae2](https://github.com/oaslananka/boardreadyops/commit/bc57ae268415df2253d24c5a24de54a6d697c8e4))
* **ci:** protect running images during runtime retention ([#985](https://github.com/oaslananka/boardreadyops/issues/985)) ([b94a55f](https://github.com/oaslananka/boardreadyops/commit/b94a55ffc93d73e99f9072a18cfcb2a4ae3caf1c))
* **ci:** scope visual snapshots to web UI changes ([#1121](https://github.com/oaslananka/boardreadyops/issues/1121)) ([55a0287](https://github.com/oaslananka/boardreadyops/commit/55a028763be763c626d83c62e234edb5c5adeec6))
* **ci:** use Docker ECR Public for pinned PostgreSQL integration images ([#1038](https://github.com/oaslananka/boardreadyops/issues/1038)) ([ffa8887](https://github.com/oaslananka/boardreadyops/commit/ffa8887411e3ae3d8c48a957934571ad28d33fe5))
* **ci:** use official PostgreSQL registry for pinned test images ([#1093](https://github.com/oaslananka/boardreadyops/issues/1093)) ([8a12eb2](https://github.com/oaslananka/boardreadyops/commit/8a12eb2a9290a567e7155dfa509aa2e9abdc4dd4))
* **cloud:** bind observed tool versions to accepted signed runs ([#1053](https://github.com/oaslananka/boardreadyops/issues/1053)) ([5ebad8f](https://github.com/oaslananka/boardreadyops/commit/5ebad8f98df777674906c0376a919d8767d17c0a))
* **cloud:** bind runner claim response to generated lease identity ([#1099](https://github.com/oaslananka/boardreadyops/issues/1099)) ([a105eea](https://github.com/oaslananka/boardreadyops/commit/a105eea50322a9360e390c51c7f6fd4e5654c768))
* **cloud:** fail safe when PR source repository is unknown ([#1097](https://github.com/oaslananka/boardreadyops/issues/1097)) ([9e69033](https://github.com/oaslananka/boardreadyops/commit/9e690331b851224e8ebf0685e99b7d5cbebe93dd))
* **cloud:** pin setup workflows to hardened OIDC contract ([#1050](https://github.com/oaslananka/boardreadyops/issues/1050)) ([95423c1](https://github.com/oaslananka/boardreadyops/commit/95423c139958df14695b413bb2c43bb434d11e65))
* **cloud:** prepare reversible policy-file migration without widening permissions ([#1148](https://github.com/oaslananka/boardreadyops/issues/1148)) ([40cfb4b](https://github.com/oaslananka/boardreadyops/commit/40cfb4bc4e7e51db1cc22838fa02527cef00f9f1))
* **cloud:** prepare safe host deploy image pin repair ([#1149](https://github.com/oaslananka/boardreadyops/issues/1149)) ([435220c](https://github.com/oaslananka/boardreadyops/commit/435220cc748676ef0b94cee6d211738ddd090c4f))
* **cloud:** reject invalid TTFUF timing and redact telemetry extras ([#1096](https://github.com/oaslananka/boardreadyops/issues/1096)) ([2d19e5f](https://github.com/oaslananka/boardreadyops/commit/2d19e5f12fc9734feba1e3ba8eb889160322291d))
* **cloud:** reject noncanonical persisted runner trust reasons ([#1098](https://github.com/oaslananka/boardreadyops/issues/1098)) ([c7ebe02](https://github.com/oaslananka/boardreadyops/commit/c7ebe026d6e0398f9211437e361ed74d0ef9e81c))
* **cloud:** rolling v1 OIDC callback compatibility without weakening authorization ([#1151](https://github.com/oaslananka/boardreadyops/issues/1151)) ([46b7c23](https://github.com/oaslananka/boardreadyops/commit/46b7c23f641c9cd8644b3df6c76f3e5af386963e))
* **cloud:** verify repository rollout visibility in both consumers ([#1147](https://github.com/oaslananka/boardreadyops/issues/1147)) ([6da0c1e](https://github.com/oaslananka/boardreadyops/commit/6da0c1e5183b6f66165fd7e391f70b37db4cd99b))
* **core:** clean runner checkout after invalid mirror setup ([#1105](https://github.com/oaslananka/boardreadyops/issues/1105)) ([a6c8b6b](https://github.com/oaslananka/boardreadyops/commit/a6c8b6b3474185b2013013d06d9e879d7f6a4101))
* **core:** recheck export bytes after attestation verification ([#1113](https://github.com/oaslananka/boardreadyops/issues/1113)) ([7dbd30b](https://github.com/oaslananka/boardreadyops/commit/7dbd30b46b5ac9106ee90db4ecb42eccd52143a5))
* **db:** validate persisted runner artifact upload metadata ([#1102](https://github.com/oaslananka/boardreadyops/issues/1102)) ([bda5901](https://github.com/oaslananka/boardreadyops/commit/bda59014a52a039161d51a7433a53eeaa453adcf))
* **deploy:** bound Docker JSON log retention for all services ([#1027](https://github.com/oaslananka/boardreadyops/issues/1027)) ([2e12d99](https://github.com/oaslananka/boardreadyops/commit/2e12d99ec874c1256fb891d63418784609be5ccb))
* **deps:** keep Mend Renovate central and remove duplicate updater ([#1029](https://github.com/oaslananka/boardreadyops/issues/1029)) ([f8332ff](https://github.com/oaslananka/boardreadyops/commit/f8332ffa8b42a2abc8060de5083a8d2476f45314))
* **deps:** make Renovate baseline repository-local ([#967](https://github.com/oaslananka/boardreadyops/issues/967)) ([17a9fec](https://github.com/oaslananka/boardreadyops/commit/17a9fecc2c80adce413e76478169f6627395b08d))
* **deps:** prevent unbounded lockfile maintenance refreshes ([#1043](https://github.com/oaslananka/boardreadyops/issues/1043)) ([238a9f0](https://github.com/oaslananka/boardreadyops/commit/238a9f04ce5fac1fcbd595f6b19783e600a14079))
* **deps:** retain digest-only Ubuntu base image rotation ([#1087](https://github.com/oaslananka/boardreadyops/issues/1087)) ([ada17aa](https://github.com/oaslananka/boardreadyops/commit/ada17aaa86ff8a9bebdec0831079b29d3d8187b7))
* **enterprise:** verify runner artifact digest before upload ([#1111](https://github.com/oaslananka/boardreadyops/issues/1111)) ([c2a9325](https://github.com/oaslananka/boardreadyops/commit/c2a9325134a50da3d9f33c159a6a291ea33ed0e7))
* **evidence:** bind graph source identities to release commit ([#451](https://github.com/oaslananka/boardreadyops/issues/451)) ([#1010](https://github.com/oaslananka/boardreadyops/issues/1010)) ([d006edd](https://github.com/oaslananka/boardreadyops/commit/d006edde459fbb920af9df254c2bb3848f76199f))
* **evidence:** label synthetic isolation proof and preserve GA trust boundary ([#1095](https://github.com/oaslananka/boardreadyops/issues/1095)) ([40a587f](https://github.com/oaslananka/boardreadyops/commit/40a587f59bd065b2fd0a8c32c4d75541c92be4db))
* **evidence:** reject ambiguous evidence graph node identities ([#995](https://github.com/oaslananka/boardreadyops/issues/995)) ([a51f6ab](https://github.com/oaslananka/boardreadyops/commit/a51f6ab44fc3c995927aa4e5282f1960540c8d1f))
* **evidence:** reject dangling graph relationships and non-release roots ([#998](https://github.com/oaslananka/boardreadyops/issues/998)) ([2d4594f](https://github.com/oaslananka/boardreadyops/commit/2d4594f647455de8af41fc19ed946f57c4012f4e))
* **evidence:** reject malformed graph integrity digests ([#451](https://github.com/oaslananka/boardreadyops/issues/451)) ([#1005](https://github.com/oaslananka/boardreadyops/issues/1005)) ([028a1ed](https://github.com/oaslananka/boardreadyops/commit/028a1ed5f24f62f1801ffc620ab87ca39460daac))
* **evidence:** validate evidence graph relationship node roles ([#451](https://github.com/oaslananka/boardreadyops/issues/451)) ([#1001](https://github.com/oaslananka/boardreadyops/issues/1001)) ([1fdd6ab](https://github.com/oaslananka/boardreadyops/commit/1fdd6ab6096529d4885f3041d8e2ca890867ba2a))
* **governance:** detect tightened policy dry-run risks ([#45](https://github.com/oaslananka/boardreadyops/issues/45)) ([#1009](https://github.com/oaslananka/boardreadyops/issues/1009)) ([cfdb9ab](https://github.com/oaslananka/boardreadyops/commit/cfdb9ab0fe221373142f22134a90675115ad7859))
* **governance:** reject cross-tenant policy inheritance ([#45](https://github.com/oaslananka/boardreadyops/issues/45)) ([#1008](https://github.com/oaslananka/boardreadyops/issues/1008)) ([bbbf156](https://github.com/oaslananka/boardreadyops/commit/bbbf156063cb3ff3b993bea7f204f31202279c70))
* **governance:** warn when review policy requirements relax ([#1112](https://github.com/oaslananka/boardreadyops/issues/1112)) ([5a08221](https://github.com/oaslananka/boardreadyops/commit/5a08221818d4c67f75853d737aa70cdd00811c6c))
* **impact:** include finding severity deltas in PR risk ([#1119](https://github.com/oaslananka/boardreadyops/issues/1119)) ([205eece](https://github.com/oaslananka/boardreadyops/commit/205eecea1e6d55afd814aed789746ec2cdbdfdb0))
* **impact:** surface release conclusion changes in PR facts ([#1122](https://github.com/oaslananka/boardreadyops/issues/1122)) ([12fb2f2](https://github.com/oaslananka/boardreadyops/commit/12fb2f29b4557205711cfa06b686f3201f6723d0))
* **manufacturing:** pin clean reviewed SHA for local export preflight ([#1045](https://github.com/oaslananka/boardreadyops/issues/1045)) ([3fde5e3](https://github.com/oaslananka/boardreadyops/commit/3fde5e33bec1ee65da41f0767521ddc40e6a6566))
* **mfg:** accept GitHub CLI signed workflow SAN string ([#1048](https://github.com/oaslananka/boardreadyops/issues/1048)) ([64d0d87](https://github.com/oaslananka/boardreadyops/commit/64d0d87fdc59912ab9fbbf357268fd18f36688ba))
* **policy:** reject missing readiness for required outputs ([#1114](https://github.com/oaslananka/boardreadyops/issues/1114)) ([a9b2ae3](https://github.com/oaslananka/boardreadyops/commit/a9b2ae3046e14277a22bc87438748aa56f5af6db))
* **privacy:** bind hold decision to erasure insert ([#44](https://github.com/oaslananka/boardreadyops/issues/44)) ([#1013](https://github.com/oaslananka/boardreadyops/issues/1013)) ([de8e3ef](https://github.com/oaslananka/boardreadyops/commit/de8e3ef3796cf3c06376a106d7d93f53e7ab95ee))
* **privacy:** validate erasure and hold scope identity ([#44](https://github.com/oaslananka/boardreadyops/issues/44)) ([#1014](https://github.com/oaslananka/boardreadyops/issues/1014)) ([6e79236](https://github.com/oaslananka/boardreadyops/commit/6e7923608135ecf8bb0e6303d9b797edd24dd935))
* **provenance:** restrict signed manufacturing proof to reviewed dispatch branches ([#1091](https://github.com/oaslananka/boardreadyops/issues/1091)) ([ca3a0e8](https://github.com/oaslananka/boardreadyops/commit/ca3a0e8bd0c75b5c9f0ec97073e362070b06cf48))
* **provenance:** revalidate export inventory before signing checksums ([#1123](https://github.com/oaslananka/boardreadyops/issues/1123)) ([7a84edc](https://github.com/oaslananka/boardreadyops/commit/7a84edc00030594207d1fe589bd9862d98fdc414))
* **release:** distinguish prepared versions from published artifacts ([#1064](https://github.com/oaslananka/boardreadyops/issues/1064)) ([c2256a8](https://github.com/oaslananka/boardreadyops/commit/c2256a8d3d024ece8b388e2ee2cc850bf5c67ed8))
* **release:** enforce complete first-party export file inventory ([#994](https://github.com/oaslananka/boardreadyops/issues/994)) ([83b44c0](https://github.com/oaslananka/boardreadyops/commit/83b44c0eb8fa566f30d2406871260973f61359c9))
* **release:** fail-closed export inventory verification across platforms ([#990](https://github.com/oaslananka/boardreadyops/issues/990)) ([dcb5984](https://github.com/oaslananka/boardreadyops/commit/dcb59849dbcc494e434d8f29e598e14f30ed0ecb))
* **release:** guard generated output cleanup against unintended data loss ([#997](https://github.com/oaslananka/boardreadyops/issues/997)) ([08a9235](https://github.com/oaslananka/boardreadyops/commit/08a9235fdce4d9ebd441c5ffba70a97056f8ddfd))
* **release:** prevent source symlink swap during fingerprinting ([#771](https://github.com/oaslananka/boardreadyops/issues/771)) ([#1016](https://github.com/oaslananka/boardreadyops/issues/1016)) ([2ac2755](https://github.com/oaslananka/boardreadyops/commit/2ac27557492c62e8fc42dcd37564d8613f9b0693))
* **release:** protect project data against unsafe output cleanup ([#1019](https://github.com/oaslananka/boardreadyops/issues/1019)) ([e5ca1da](https://github.com/oaslananka/boardreadyops/commit/e5ca1da1e2fa9b95a01470674af164e613a6a81d))
* **release:** reject empty KiCad source verification ([#771](https://github.com/oaslananka/boardreadyops/issues/771)) ([#1002](https://github.com/oaslananka/boardreadyops/issues/1002)) ([50840ad](https://github.com/oaslananka/boardreadyops/commit/50840adf0765a6dd10db5dada95a5789a7b9168d))
* **release:** reject malformed artifact inventory before verifying ([#1101](https://github.com/oaslananka/boardreadyops/issues/1101)) ([b6db506](https://github.com/oaslananka/boardreadyops/commit/b6db506a6eb20b740d3fb7cf3e27c450f319f5fb))
* **release:** reject parent symlink swaps in attested subjects ([#1092](https://github.com/oaslananka/boardreadyops/issues/1092)) ([39c8915](https://github.com/oaslananka/boardreadyops/commit/39c8915a8f4f827b3328ffcacfec6ac365db1a68))
* **release:** reject source-hiding directory symlinks ([#771](https://github.com/oaslananka/boardreadyops/issues/771)) ([#1011](https://github.com/oaslananka/boardreadyops/issues/1011)) ([75dded2](https://github.com/oaslananka/boardreadyops/commit/75dded2e4b05f651bdffaf517e2654346ae1abe2))
* **release:** reject symlink swaps while hashing attested subjects ([#1088](https://github.com/oaslananka/boardreadyops/issues/1088)) ([0d7c769](https://github.com/oaslananka/boardreadyops/commit/0d7c769c629ae920ccf6c89b2c6f7acba83b72a1)), closes [#771](https://github.com/oaslananka/boardreadyops/issues/771)
* **release:** reject symlinked KiCad source inputs ([#771](https://github.com/oaslananka/boardreadyops/issues/771)) ([#1007](https://github.com/oaslananka/boardreadyops/issues/1007)) ([10e0df8](https://github.com/oaslananka/boardreadyops/commit/10e0df854b3b37658986f5bcf72b5f1511f9ec19))
* **release:** reject unreadable KiCad source during fingerprinting ([#1000](https://github.com/oaslananka/boardreadyops/issues/1000)) ([bf06dba](https://github.com/oaslananka/boardreadyops/commit/bf06dba40961c4b6902f0a4e6c62bf1cf7b322be))
* **release:** report unlisted evidence files and support strict coverage ([#1100](https://github.com/oaslananka/boardreadyops/issues/1100)) ([7c10c07](https://github.com/oaslananka/boardreadyops/commit/7c10c073e9585e4df596b806f16f4b057789c5f6))
* **release:** verify attested subject identity on macOS ([#1089](https://github.com/oaslananka/boardreadyops/issues/1089)) ([b608b03](https://github.com/oaslananka/boardreadyops/commit/b608b030c55333e98335a2fb2e2f496e88f9f1fe))
* **report:** prevent mixed PR-base and prior-run fabrication comparisons ([#1146](https://github.com/oaslananka/boardreadyops/issues/1146)) ([f8edef0](https://github.com/oaslananka/boardreadyops/commit/f8edef07e605882a4b6f831e38d5419dc3401584))
* **report:** show hardware impact in default GitHub PR comment ([#1145](https://github.com/oaslananka/boardreadyops/issues/1145)) ([022c85a](https://github.com/oaslananka/boardreadyops/commit/022c85aa289d3e44b383fdc705b240c46d442ebe))
* **retention:** defer held deletion leases before local unlink ([#1068](https://github.com/oaslananka/boardreadyops/issues/1068)) ([7901344](https://github.com/oaslananka/boardreadyops/commit/79013448bde222988ca4a40573a492517e533633))
* **retention:** honor case-insensitive GitHub tenant holds ([#1070](https://github.com/oaslananka/boardreadyops/issues/1070)) ([468973d](https://github.com/oaslananka/boardreadyops/commit/468973df713c642a9f40257372984025332e7489))
* **retention:** honor case-insensitive tenant holds in automatic erasure paths ([#1072](https://github.com/oaslananka/boardreadyops/issues/1072)) ([450d5d3](https://github.com/oaslananka/boardreadyops/commit/450d5d340b0a5ba55adc2708bba4afce17ec480a))
* **retention:** match user-scoped GitHub login holds case-insensitively ([#1073](https://github.com/oaslananka/boardreadyops/issues/1073)) ([afe0eee](https://github.com/oaslananka/boardreadyops/commit/afe0eee545f5bea90402f07595526f63c825fb51))
* **retention:** preserve case-equivalent tenant policies during expiry ([#1076](https://github.com/oaslananka/boardreadyops/issues/1076)) ([7b0c447](https://github.com/oaslananka/boardreadyops/commit/7b0c447bebc17bf22d72eb356de4cb67a875fc72))
* **retention:** verify destructive lease expiry with PostgreSQL clock ([#1071](https://github.com/oaslananka/boardreadyops/issues/1071)) ([8006c79](https://github.com/oaslananka/boardreadyops/commit/8006c7921bdf46365f716f954e8e36108d2b45b6))
* **rules:** clean temporary test fixtures ([#975](https://github.com/oaslananka/boardreadyops/issues/975)) ([a52e304](https://github.com/oaslananka/boardreadyops/commit/a52e304a6ad396d8296dd2343f89d4bbb9c424f4))
* **runner:** cancel Git checkout on shutdown ([#1116](https://github.com/oaslananka/boardreadyops/issues/1116)) ([d8f5c29](https://github.com/oaslananka/boardreadyops/commit/d8f5c29cfe77b35404b96aea2031fcc32b15a747))
* **runner:** fail closed when execution report is missing ([#1115](https://github.com/oaslananka/boardreadyops/issues/1115)) ([9b0e893](https://github.com/oaslananka/boardreadyops/commit/9b0e893be8028ac2a4395575c8b08d2d7b647afb))
* **runner:** reserve customer artifact attempt before handoff ([#1118](https://github.com/oaslananka/boardreadyops/issues/1118)) ([7eb893c](https://github.com/oaslananka/boardreadyops/commit/7eb893c89cff47451673a7b8fa21ddfb51309bd7))
* **security:** patch audited runtime and transitive dependencies ([#982](https://github.com/oaslananka/boardreadyops/issues/982)) ([a4cfac3](https://github.com/oaslananka/boardreadyops/commit/a4cfac3235f864da4dc8d114f7d53ed896810bc0))
* **security:** pin bounded BigInt parsing for Action bundle ([#1040](https://github.com/oaslananka/boardreadyops/issues/1040)) ([1c994b9](https://github.com/oaslananka/boardreadyops/commit/1c994b901c8dd1d06efe95aaefa2ea70a853fe9f))
* **security:** upgrade pnpm to patched 11.11.0 with integrity pin ([#1032](https://github.com/oaslananka/boardreadyops/issues/1032)) ([bbe2565](https://github.com/oaslananka/boardreadyops/commit/bbe2565669fd2b14db1ac30beb3f8d1001df58b2))
* **ux:** align governance screen with actual hosted enforcement ([#1126](https://github.com/oaslananka/boardreadyops/issues/1126)) ([257e59c](https://github.com/oaslananka/boardreadyops/commit/257e59c0d40186f478dd0b0a61f56ad3c0e4800d))
* **ux:** clarify command palette search scope ([#1132](https://github.com/oaslananka/boardreadyops/issues/1132)) ([9904abc](https://github.com/oaslananka/boardreadyops/commit/9904abce5d7cb9c862691a9c055349d55f10fce1))
* **ux:** confirm queued previews and wrap run actions on tablets ([#1127](https://github.com/oaslananka/boardreadyops/issues/1127)) ([ac120b8](https://github.com/oaslananka/boardreadyops/commit/ac120b86711a2b3eddc959cc4cbd7e4c98788ad4))
* **ux:** describe only the hosted-enforced policy layers ([#1141](https://github.com/oaslananka/boardreadyops/issues/1141)) ([0fc2648](https://github.com/oaslananka/boardreadyops/commit/0fc2648807249e14c8cbafa11d16d57f8a2c74df))
* **ux:** distinguish missing readiness score from safe-mode trust ([#1143](https://github.com/oaslananka/boardreadyops/issues/1143)) ([a32c775](https://github.com/oaslananka/boardreadyops/commit/a32c7752202edcf5970f7dc57dd06ed6be72f61d))
* **ux:** distinguish recorded alerts and repository readiness ([#1128](https://github.com/oaslananka/boardreadyops/issues/1128)) ([61b02bd](https://github.com/oaslananka/boardreadyops/commit/61b02bdbf12ea240f6b1c457339b739ef228c7c1))
* **ux:** distinguish run execution from readiness decision ([#1134](https://github.com/oaslananka/boardreadyops/issues/1134)) ([6c1ca8b](https://github.com/oaslananka/boardreadyops/commit/6c1ca8b40a32a6a3bd633a4eeae64531a22c02a1))
* **ux:** explain project workspace versus GitHub repository scope ([#1129](https://github.com/oaslananka/boardreadyops/issues/1129)) ([801faf0](https://github.com/oaslananka/boardreadyops/commit/801faf02b3e6c68c0e09b581fa0a6a745dc3af00))
* **ux:** expose project actions on mobile ([#1131](https://github.com/oaslananka/boardreadyops/issues/1131)) ([9d4bfc9](https://github.com/oaslananka/boardreadyops/commit/9d4bfc95f59cc81714e0795171aac3230ec28dc3))
* **ux:** guide first-use empty states ([#1133](https://github.com/oaslananka/boardreadyops/issues/1133)) ([b91d8e6](https://github.com/oaslananka/boardreadyops/commit/b91d8e6955b84c58968f7ab7101a1bd08b6ca515))
* **ux:** guide verified setup to runs ([#1130](https://github.com/oaslananka/boardreadyops/issues/1130)) ([874dfd8](https://github.com/oaslananka/boardreadyops/commit/874dfd832b31616dc649939769b1186e65da97ca))
* **ux:** label live review policy as current, not historical proof ([#1144](https://github.com/oaslananka/boardreadyops/issues/1144)) ([a4b0c07](https://github.com/oaslananka/boardreadyops/commit/a4b0c0724035e8ac90f6ed30891360c8aeb62190))
* **web:** bind latest board snapshot source to its run ([#1061](https://github.com/oaslananka/boardreadyops/issues/1061)) ([4f4c4f4](https://github.com/oaslananka/boardreadyops/commit/4f4c4f459cc31ddef4601abf18f1486cdd4b4d1c))
* **web:** categorize repository action recovery ([#937](https://github.com/oaslananka/boardreadyops/issues/937)) ([370a084](https://github.com/oaslananka/boardreadyops/commit/370a084458085601685fda2769c1327c855d79e6))
* **web:** clarify board source mismatch and Review journey ([#1062](https://github.com/oaslananka/boardreadyops/issues/1062)) ([97cefc7](https://github.com/oaslananka/boardreadyops/commit/97cefc7863ae92b7e3ff29e5c6582692e5a6356b))
* **web:** connect exact runs to explicit review workflow ([#1054](https://github.com/oaslananka/boardreadyops/issues/1054)) ([d585ec8](https://github.com/oaslananka/boardreadyops/commit/d585ec8f0b1774efe85c62d201153c7276f04f37))
* **web:** correct public demo links and readiness retention smoke ([#984](https://github.com/oaslananka/boardreadyops/issues/984)) ([eee445c](https://github.com/oaslananka/boardreadyops/commit/eee445c0bb0a6172288bea3acc1b561d1100d0af))
* **web:** enforce destructive confirmation preconditions ([#939](https://github.com/oaslananka/boardreadyops/issues/939)) ([e426102](https://github.com/oaslananka/boardreadyops/commit/e4261029bda83e56267b39ec30400e2e23e8df69))
* **web:** expose effective retention lifecycle ([#958](https://github.com/oaslananka/boardreadyops/issues/958)) ([69956cd](https://github.com/oaslananka/boardreadyops/commit/69956cd26b46a9490f2db3e39228065e18d1dded))
* **web:** keep public manufacturing provenance claims evidence-based ([#445](https://github.com/oaslananka/boardreadyops/issues/445)) ([#1017](https://github.com/oaslananka/boardreadyops/issues/1017)) ([508c245](https://github.com/oaslananka/boardreadyops/commit/508c2459071a82901e8003b65ee403f9d2d74381))
* **web:** make release findings actionable and onboarding claims honest ([#1051](https://github.com/oaslananka/boardreadyops/issues/1051)) ([4638a8b](https://github.com/oaslananka/boardreadyops/commit/4638a8bc4870fbdbfa087918ae783b45b410ee5d))
* **web:** normalize customer-facing plan and status labels ([#940](https://github.com/oaslananka/boardreadyops/issues/940)) ([dea2ddf](https://github.com/oaslananka/boardreadyops/commit/dea2ddf11af5d078acc29af35a075f5c9e1af8e9))
* **web:** pin licensed local fonts for deterministic Linux/Windows builds ([#1157](https://github.com/oaslananka/boardreadyops/issues/1157)) ([#1158](https://github.com/oaslananka/boardreadyops/issues/1158)) ([d023b1a](https://github.com/oaslananka/boardreadyops/commit/d023b1a0b32f0146448c9acaeabd5aff8815f960))
* **web:** preserve completed setup probe status across revisions ([#987](https://github.com/oaslananka/boardreadyops/issues/987)) ([dfde549](https://github.com/oaslananka/boardreadyops/commit/dfde549098b95ef96a55114e98785a9648a8a9fd))
* **web:** provide diagnostic-specific finding remediation ([#1057](https://github.com/oaslananka/boardreadyops/issues/1057)) ([76616b2](https://github.com/oaslananka/boardreadyops/commit/76616b2c4f2accdc01361f3e88b128156a3dfaa9))
* **web:** reject oversized Stripe and runner callback bodies ([#1020](https://github.com/oaslananka/boardreadyops/issues/1020)) ([4fa426a](https://github.com/oaslananka/boardreadyops/commit/4fa426abe463449c45720f2a7aaafc5427be8d01))
* **web:** scope board evidence and review readiness truthfully ([#1058](https://github.com/oaslananka/boardreadyops/issues/1058)) ([1af87bb](https://github.com/oaslananka/boardreadyops/commit/1af87bbe64d0f96ffbb383652649735de7329ff2))
* **web:** separate board source warning elements for accessibility ([#1063](https://github.com/oaslananka/boardreadyops/issues/1063)) ([821aa5a](https://github.com/oaslananka/boardreadyops/commit/821aa5a37492f0fbee04ab383bbc0a0dc71e0d29))
* **web:** separate unavailable uploads from paid entitlements ([#1056](https://github.com/oaslananka/boardreadyops/issues/1056)) ([95a2f93](https://github.com/oaslananka/boardreadyops/commit/95a2f937887dfe0ad9d4646491342e34ada35dd7))
* **web:** surface next actions and clarify dashboard inventory ([#1052](https://github.com/oaslananka/boardreadyops/issues/1052)) ([9d8d209](https://github.com/oaslananka/boardreadyops/commit/9d8d209b85638c18fc3745807f851ba812b45917))

## [1.68.3](https://github.com/oaslananka/boardreadyops/compare/v1.68.2...v1.68.3) (2026-10-03)


### Bug Fixes

* **ci:** add bounded cloud repository commissioning ([#910](https://github.com/oaslananka/boardreadyops/issues/910)) ([e957b75](https://github.com/oaslananka/boardreadyops/commit/e957b7521e59802e7f73e614afa88c7672cc358d))
* **ci:** bootstrap legacy rollout policy safely ([#911](https://github.com/oaslananka/boardreadyops/issues/911)) ([a68635c](https://github.com/oaslananka/boardreadyops/commit/a68635c92e5bfa517bafb2e99d224c9a6713b5de))
* **ci:** expose aggregate deploy disk diagnostics ([#907](https://github.com/oaslananka/boardreadyops/issues/907)) ([8df1080](https://github.com/oaslananka/boardreadyops/commit/8df10802423a6213396bdf9c1223604aabda0578))
* **ci:** follow Compose base-file precedence ([#912](https://github.com/oaslananka/boardreadyops/issues/912)) ([ae184cb](https://github.com/oaslananka/boardreadyops/commit/ae184cb99ea2da0197ff50da23fe488d7515594a))
* **ci:** harden release-policy mount verification ([#914](https://github.com/oaslananka/boardreadyops/issues/914)) ([621fd85](https://github.com/oaslananka/boardreadyops/commit/621fd85887ef02f29b5ff9a1761fbbd81bd4630c))
* **ci:** make low-space rollback retention selectable ([#908](https://github.com/oaslananka/boardreadyops/issues/908)) ([a642074](https://github.com/oaslananka/boardreadyops/commit/a642074d7a3a86b59d2b637d47a7f29e7b34ed81))
* **ci:** persist commissioned release policy across deploys ([#913](https://github.com/oaslananka/boardreadyops/issues/913)) ([430ca08](https://github.com/oaslananka/boardreadyops/commit/430ca087356645c38c07a23c12d414c3dace1989))
* **ci:** reclaim build cache before low-disk deploy ([#932](https://github.com/oaslananka/boardreadyops/issues/932)) ([fc026e3](https://github.com/oaslananka/boardreadyops/commit/fc026e36269d8fb626175747f53ef437217c9512))
* **ci:** unblock cloud deploy with opt-in rollback retention ([#906](https://github.com/oaslananka/boardreadyops/issues/906)) ([6df9326](https://github.com/oaslananka/boardreadyops/commit/6df93265a8870adf1762d91bf8035bc8fee1fc7b))
* **ci:** verify security headers after production deploy ([#933](https://github.com/oaslananka/boardreadyops/issues/933)) ([7c66f7a](https://github.com/oaslananka/boardreadyops/commit/7c66f7a740476e833458fc96dac93f0edf12d241))
* **cloud:** repair repository action dispatch path ([#904](https://github.com/oaslananka/boardreadyops/issues/904)) ([f616b53](https://github.com/oaslananka/boardreadyops/commit/f616b53379d241ae9688e625463171c29f731b36))
* **deps:** remediate current security advisories ([#931](https://github.com/oaslananka/boardreadyops/issues/931)) ([e7735e9](https://github.com/oaslananka/boardreadyops/commit/e7735e9a3d172f78347f969cd813e60c6345a95f))
* **deps:** remove unpatched dev-only transitive advisories ([#934](https://github.com/oaslananka/boardreadyops/issues/934)) ([6fc0bce](https://github.com/oaslananka/boardreadyops/commit/6fc0bce82642c04c57a123cdf5658eed97caf1f0))
* **web:** add baseline browser security headers ([#923](https://github.com/oaslananka/boardreadyops/issues/923)) ([c945397](https://github.com/oaslananka/boardreadyops/commit/c945397b1b13c392f1eeaf343b97cea69017fdcb))
* **web:** avoid unsupported ingestion default ([#919](https://github.com/oaslananka/boardreadyops/issues/919)) ([932db3b](https://github.com/oaslananka/boardreadyops/commit/932db3b744c818159a3fff15cb1ebb2f91aa210a))
* **web:** collapse duplicate contract setup preset ([#929](https://github.com/oaslananka/boardreadyops/issues/929)) ([7963a49](https://github.com/oaslananka/boardreadyops/commit/7963a49ce9ed2227ef1e98292a5e703b659b1545))
* **web:** contextualize repeated action labels ([#925](https://github.com/oaslananka/boardreadyops/issues/925)) ([31869f4](https://github.com/oaslananka/boardreadyops/commit/31869f4d2411b903b8f9ab1c03b3f1d35b73b872))
* **web:** explain run review release lifecycle ([#935](https://github.com/oaslananka/boardreadyops/issues/935)) ([43c20ed](https://github.com/oaslananka/boardreadyops/commit/43c20ede98fb8643472f09f830e999addaa0986b))
* **web:** gate deliveries on validated revisions ([#921](https://github.com/oaslananka/boardreadyops/issues/921)) ([765c9ad](https://github.com/oaslananka/boardreadyops/commit/765c9ad3e98481c24523a22ebb3b19bba0b756d6))
* **web:** make setup readiness actionable ([#917](https://github.com/oaslananka/boardreadyops/issues/917)) ([1156d98](https://github.com/oaslananka/boardreadyops/commit/1156d983aebd3592b6390f06eada35c934d78304))
* **web:** persist repository onboarding state ([#915](https://github.com/oaslananka/boardreadyops/issues/915)) ([fca265c](https://github.com/oaslananka/boardreadyops/commit/fca265cc4fe4e25e468f1a7080b50801db2b4441))
* **web:** route Workspace settings to access settings ([#924](https://github.com/oaslananka/boardreadyops/issues/924)) ([a80146a](https://github.com/oaslananka/boardreadyops/commit/a80146a7f5ccac5c8ddf43ffa58862b38c323f9d))
* **web:** verify workspace member identities ([#918](https://github.com/oaslananka/boardreadyops/issues/918)) ([d203dcf](https://github.com/oaslananka/boardreadyops/commit/d203dcfdb26f0ef4347df01f4e9bbe8718e260e4))

## [1.68.2](https://github.com/oaslananka/boardreadyops/compare/v1.68.1...v1.68.2) (2026-09-25)


### Bug Fixes

* **web:** allow full Google preview snippets ([#845](https://github.com/oaslananka/boardreadyops/issues/845)) ([d5014e6](https://github.com/oaslananka/boardreadyops/commit/d5014e6176da2497a7b9d9b304bee2a30c8ce642))

## [1.68.1](https://github.com/oaslananka/boardreadyops/compare/v1.68.0...v1.68.1) (2026-09-24)


### Bug Fixes

* resolve issue [#839](https://github.com/oaslananka/boardreadyops/issues/839) ([#840](https://github.com/oaslananka/boardreadyops/issues/840)) ([bc09198](https://github.com/oaslananka/boardreadyops/commit/bc09198b6c4f475a7e07ca6351f6eee021b9b0d9))

## [1.68.0](https://github.com/oaslananka/boardreadyops/compare/v1.67.0...v1.68.0) (2026-09-22)


### Features

* complete 2026-09-22 assurance hardening program ([#835](https://github.com/oaslananka/boardreadyops/issues/835)) ([2b26d04](https://github.com/oaslananka/boardreadyops/commit/2b26d04c71232ad26f648bbeea103dda0ace9173))

## [1.67.0](https://github.com/oaslananka/boardreadyops/compare/v1.66.1...v1.67.0) (2026-09-22)


### Features

* **mfg:** complete trustworthy release gate validation rules ([#832](https://github.com/oaslananka/boardreadyops/issues/832)) ([f643d0f](https://github.com/oaslananka/boardreadyops/commit/f643d0f1daaeace1807539586bf350a8ca57120c))

## [1.66.1](https://github.com/oaslananka/boardreadyops/compare/v1.66.0...v1.66.1) (2026-09-21)


### Bug Fixes

* **ci:** classify type-only mutation targets semantically ([#829](https://github.com/oaslananka/boardreadyops/issues/829)) ([ad11cd7](https://github.com/oaslananka/boardreadyops/commit/ad11cd7e95f7fe9cf9d818e95419b5095d13e9da))

## [1.66.0](https://github.com/oaslananka/boardreadyops/compare/v1.65.1...v1.66.0) (2026-09-18)


### Features

* **release:** add verifiable hardware release passport v1 ([#448](https://github.com/oaslananka/boardreadyops/issues/448)) ([#827](https://github.com/oaslananka/boardreadyops/issues/827)) ([ca84ca7](https://github.com/oaslananka/boardreadyops/commit/ca84ca703ec304501a878c3c0538ad934500a0a5))

## [1.65.1](https://github.com/oaslananka/boardreadyops/compare/v1.65.0...v1.65.1) (2026-09-18)


### Bug Fixes

* **kicad:** stabilize full-suite flaky specs ([#763](https://github.com/oaslananka/boardreadyops/issues/763)) ([#824](https://github.com/oaslananka/boardreadyops/issues/824)) ([43d653b](https://github.com/oaslananka/boardreadyops/commit/43d653b0fb8ec0b33974c61d01b80631c012d33e))

## [1.65.0](https://github.com/oaslananka/boardreadyops/compare/v1.64.0...v1.65.0) (2026-09-18)


### Features

* **manufacturing:** implement footprint mount-type parsing and paste coverage rule ([#784](https://github.com/oaslananka/boardreadyops/issues/784), [#770](https://github.com/oaslananka/boardreadyops/issues/770)) ([#822](https://github.com/oaslananka/boardreadyops/issues/822)) ([10785fa](https://github.com/oaslananka/boardreadyops/commit/10785fa7da30078d9bce91a22f2fdd0c5da19493))

## [1.64.0](https://github.com/oaslananka/boardreadyops/compare/v1.63.0...v1.64.0) (2026-09-15)


### Features

* **report:** say that the SBOM's firmware scope is the repository, not a board ([#814](https://github.com/oaslananka/boardreadyops/issues/814)) ([7e2e373](https://github.com/oaslananka/boardreadyops/commit/7e2e373b80c1bb9699fa868e4e0c169dc39634cb)), closes [#798](https://github.com/oaslananka/boardreadyops/issues/798)


### Bug Fixes

* **cloud:** name the repository in an advisory notification, not its UUID ([#815](https://github.com/oaslananka/boardreadyops/issues/815)) ([27f64b6](https://github.com/oaslananka/boardreadyops/commit/27f64b6aa010f1c8580e97bdaf1eb4f113ce5300))

## [1.63.0](https://github.com/oaslananka/boardreadyops/compare/v1.62.1...v1.63.0) (2026-09-15)


### Features

* **cloud:** tell someone when a firmware advisory is found ([#812](https://github.com/oaslananka/boardreadyops/issues/812)) ([f4194b7](https://github.com/oaslananka/boardreadyops/commit/f4194b796badfa266a7d0acdea5edd5db03d88c4))

## [1.62.1](https://github.com/oaslananka/boardreadyops/compare/v1.62.0...v1.62.1) (2026-09-15)


### Bug Fixes

* **web:** say why a dashboard action failed, and typecheck the app that holds it ([#810](https://github.com/oaslananka/boardreadyops/issues/810)) ([74d5b2f](https://github.com/oaslananka/boardreadyops/commit/74d5b2f2377b4a4a6ce4bfe882926804260779a6)), closes [#800](https://github.com/oaslananka/boardreadyops/issues/800)

## [1.62.0](https://github.com/oaslananka/boardreadyops/compare/v1.61.0...v1.62.0) (2026-09-15)


### Features

* **cloud:** scan firmware identifiers on a timer, and count what was not looked at ([#808](https://github.com/oaslananka/boardreadyops/issues/808)) ([53772df](https://github.com/oaslananka/boardreadyops/commit/53772dfb1f6ce130c74d1f4b05d9fd3425729510)), closes [#755](https://github.com/oaslananka/boardreadyops/issues/755) [#804](https://github.com/oaslananka/boardreadyops/issues/804)

## [1.61.0](https://github.com/oaslananka/boardreadyops/compare/v1.60.1...v1.61.0) (2026-09-15)


### Features

* **cloud:** ask OSV and NVD, without letting three answers become one ([#803](https://github.com/oaslananka/boardreadyops/issues/803)) ([47deb14](https://github.com/oaslananka/boardreadyops/commit/47deb14ddafed7359ac62807020f023b3316b2ff))

## [1.60.1](https://github.com/oaslananka/boardreadyops/compare/v1.60.0...v1.60.1) (2026-09-15)


### Bug Fixes

* **core:** stop a finding's fingerprint depending on the machine's locale ([#805](https://github.com/oaslananka/boardreadyops/issues/805)) ([aae024f](https://github.com/oaslananka/boardreadyops/commit/aae024f247a889fb71a49a34e6dac072c3097362)), closes [#795](https://github.com/oaslananka/boardreadyops/issues/795)

## [1.60.0](https://github.com/oaslananka/boardreadyops/compare/v1.59.0...v1.60.0) (2026-09-15)


### Features

* **db:** persist firmware dependencies, and send the BOMs that never arrived ([#801](https://github.com/oaslananka/boardreadyops/issues/801)) ([46040a4](https://github.com/oaslananka/boardreadyops/commit/46040a4b130bf9c5ec735d773342623d5af201d2)), closes [#800](https://github.com/oaslananka/boardreadyops/issues/800)

## [1.59.0](https://github.com/oaslananka/boardreadyops/compare/v1.58.0...v1.59.0) (2026-09-15)


### Features

* **report:** give a pinned ESP-IDF version a CPE in the device SBOM ([#797](https://github.com/oaslananka/boardreadyops/issues/797)) ([d89fd63](https://github.com/oaslananka/boardreadyops/commit/d89fd6333a3aab68ab923c7dd05f8739d32fbbe2)), closes [#785](https://github.com/oaslananka/boardreadyops/issues/785)

## [1.58.0](https://github.com/oaslananka/boardreadyops/compare/v1.57.0...v1.58.0) (2026-09-15)


### Features

* **report:** put firmware dependencies in the device SBOM ([#793](https://github.com/oaslananka/boardreadyops/issues/793)) ([3ed040f](https://github.com/oaslananka/boardreadyops/commit/3ed040fbcc82cd7307694ebec95f17cb2d67028b)), closes [#785](https://github.com/oaslananka/boardreadyops/issues/785)

## [1.57.0](https://github.com/oaslananka/boardreadyops/compare/v1.56.0...v1.57.0) (2026-09-15)


### Features

* **mfg:** flag a copper side with no solder mask ([#775](https://github.com/oaslananka/boardreadyops/issues/775)) ([58fb82a](https://github.com/oaslananka/boardreadyops/commit/58fb82aaad02474909788cc1b1a820e25ce8714b))

## [1.56.0](https://github.com/oaslananka/boardreadyops/compare/v1.55.0...v1.56.0) (2026-09-15)


### Features

* **report:** say whether an SBOM component's identifier can be looked up ([#790](https://github.com/oaslananka/boardreadyops/issues/790)) ([538e961](https://github.com/oaslananka/boardreadyops/commit/538e96187fe4391052bfcd18d366270d3d10f9d6)), closes [#785](https://github.com/oaslananka/boardreadyops/issues/785)


### Bug Fixes

* **governance:** keep the documentation label on documentation changes ([#791](https://github.com/oaslananka/boardreadyops/issues/791)) ([a968b0c](https://github.com/oaslananka/boardreadyops/commit/a968b0cd511ae4db6b71a2282fe83f8d5fcbae57))

## [1.55.0](https://github.com/oaslananka/boardreadyops/compare/v1.54.0...v1.55.0) (2026-09-15)


### Features

* **rules:** read ESP-IDF dependencies and say which cannot be looked up ([#786](https://github.com/oaslananka/boardreadyops/issues/786)) ([a7ff772](https://github.com/oaslananka/boardreadyops/commit/a7ff772fea33f24fef369085716e8d6bfd60cab5)), closes [#785](https://github.com/oaslananka/boardreadyops/issues/785)


### Bug Fixes

* **ci:** give the supply-chain trust check room to finish its fetches ([#789](https://github.com/oaslananka/boardreadyops/issues/789)) ([49a0964](https://github.com/oaslananka/boardreadyops/commit/49a096430c0c874bec0ad8ea088deb1cd4e37dd1)), closes [#787](https://github.com/oaslananka/boardreadyops/issues/787)

## [1.54.0](https://github.com/oaslananka/boardreadyops/compare/v1.53.0...v1.54.0) (2026-09-15)


### Features

* **cloud:** tell a supply alert which boards it affects ([#781](https://github.com/oaslananka/boardreadyops/issues/781)) ([3a34443](https://github.com/oaslananka/boardreadyops/commit/3a344438c994fcfb3853bc6e60a8e7bcc2538e67))

## [1.53.0](https://github.com/oaslananka/boardreadyops/compare/v1.52.0...v1.53.0) (2026-09-15)


### Features

* **db:** answer which shipped boards contain a part ([#778](https://github.com/oaslananka/boardreadyops/issues/778)) ([771c3d2](https://github.com/oaslananka/boardreadyops/commit/771c3d20577d7e3e5521ee38b99bb6b05304505e))


### Bug Fixes

* **report:** add the evidence summary to the findings schema ([#777](https://github.com/oaslananka/boardreadyops/issues/777)) ([4bd2829](https://github.com/oaslananka/boardreadyops/commit/4bd2829d5a8a54370fba6d7c0d35de71ae775283))

## [1.52.0](https://github.com/oaslananka/boardreadyops/compare/v1.51.0...v1.52.0) (2026-09-15)


### Features

* **report:** show whether the verdict was measured or inferred ([#768](https://github.com/oaslananka/boardreadyops/issues/768)) ([b4ac1f3](https://github.com/oaslananka/boardreadyops/commit/b4ac1f38cbfef17bab756905c0c2d87484ff3964))

## [1.51.0](https://github.com/oaslananka/boardreadyops/compare/v1.50.1...v1.51.0) (2026-09-15)


### Features

* **vendors:** make a manufacturing profile say where its numbers came from ([#773](https://github.com/oaslananka/boardreadyops/issues/773)) ([e8bc4c3](https://github.com/oaslananka/boardreadyops/commit/e8bc4c3c6edf039e7db5ad0682b6030f6d0cee43))

## [1.50.1](https://github.com/oaslananka/boardreadyops/compare/v1.50.0...v1.50.1) (2026-09-15)


### Bug Fixes

* **mfg:** compare drill diameters instead of matching digits in text ([#769](https://github.com/oaslananka/boardreadyops/issues/769)) ([e523cd0](https://github.com/oaslananka/boardreadyops/commit/e523cd04c303b231130a960f4178245fef11f97d))

## [1.50.0](https://github.com/oaslananka/boardreadyops/compare/v1.49.0...v1.50.0) (2026-09-15)


### Features

* **mfg:** let a gerber file say what it is, instead of reading its name ([#766](https://github.com/oaslananka/boardreadyops/issues/766)) ([05a63e0](https://github.com/oaslananka/boardreadyops/commit/05a63e0676a3d2cff402b1267db40497d90291b8))

## [1.49.0](https://github.com/oaslananka/boardreadyops/compare/v1.48.0...v1.49.0) (2026-09-15)


### Features

* **mfg:** read the drill files instead of trusting their names ([#764](https://github.com/oaslananka/boardreadyops/issues/764)) ([79482a3](https://github.com/oaslananka/boardreadyops/commit/79482a3cfffb5a80bdc0e5979f3de77e75888097))

## [1.48.0](https://github.com/oaslananka/boardreadyops/compare/v1.47.1...v1.48.0) (2026-09-14)


### Features

* **cloud:** let an operator resolve a workspace slug, and record the demo corpus licence ([#760](https://github.com/oaslananka/boardreadyops/issues/760)) ([a3fae17](https://github.com/oaslananka/boardreadyops/commit/a3fae179b8e986376a1f9823cf2c5ed22242c864))

## [1.47.1](https://github.com/oaslananka/boardreadyops/compare/v1.47.0...v1.47.1) (2026-09-14)


### Bug Fixes

* **web:** say which namespace the slug collides in, and stop claiming a base-run diff ([#750](https://github.com/oaslananka/boardreadyops/issues/750)) ([9ea60ee](https://github.com/oaslananka/boardreadyops/commit/9ea60ee65c54d6a290f58b05628e02b9dd4bf2e9))

## [1.47.0](https://github.com/oaslananka/boardreadyops/compare/v1.46.0...v1.47.0) (2026-09-14)


### Features

* **web:** send the landing page somewhere the product is running ([#743](https://github.com/oaslananka/boardreadyops/issues/743)) ([e453b42](https://github.com/oaslananka/boardreadyops/commit/e453b427a6d63e99621ad7f4d33133b5119b0977))

## [1.46.0](https://github.com/oaslananka/boardreadyops/compare/v1.45.0...v1.46.0) (2026-09-14)


### Features

* **web:** page the long lists and name what the short ones assume ([#740](https://github.com/oaslananka/boardreadyops/issues/740)) ([e956f4d](https://github.com/oaslananka/boardreadyops/commit/e956f4d3660ad4663795d4cb479b3fa7c0abf4da))

## [1.45.0](https://github.com/oaslananka/boardreadyops/compare/v1.44.0...v1.45.0) (2026-09-14)


### Features

* **web:** answer four questions the product left hanging ([#738](https://github.com/oaslananka/boardreadyops/issues/738)) ([3430a90](https://github.com/oaslananka/boardreadyops/commit/3430a904616e9c3cd250da1c7eb9f6d9759181f1))

## [1.44.0](https://github.com/oaslananka/boardreadyops/compare/v1.43.1...v1.44.0) (2026-09-14)


### Features

* **web:** let people undo what the create forms made ([#732](https://github.com/oaslananka/boardreadyops/issues/732)) ([6b41836](https://github.com/oaslananka/boardreadyops/commit/6b418362a89bc45a4a1f18fb0cf4f0a2e4ce86ba))

## [1.43.1](https://github.com/oaslananka/boardreadyops/compare/v1.43.0...v1.43.1) (2026-09-14)


### Bug Fixes

* **web:** stop the review search field collapsing to nothing ([#733](https://github.com/oaslananka/boardreadyops/issues/733)) ([7de4e57](https://github.com/oaslananka/boardreadyops/commit/7de4e57ced3f405599ee17b8397c11d8fe1d17e3))

## [1.43.0](https://github.com/oaslananka/boardreadyops/compare/v1.42.1...v1.43.0) (2026-09-14)


### Features

* wire the product's real capabilities to the dashboard, and tell people what it finds ([#729](https://github.com/oaslananka/boardreadyops/issues/729)) ([5192fcf](https://github.com/oaslananka/boardreadyops/commit/5192fcf76ed2cc3ec453a6e7ca5377eb85c56842))

## [1.42.1](https://github.com/oaslananka/boardreadyops/compare/v1.42.0...v1.42.1) (2026-09-10)


### Bug Fixes

* **web:** give labelled panels region semantics ([#726](https://github.com/oaslananka/boardreadyops/issues/726)) ([1686379](https://github.com/oaslananka/boardreadyops/commit/168637920fb7400413c3c55f61bca0be831e2a61))

## [1.42.0](https://github.com/oaslananka/boardreadyops/compare/v1.41.5...v1.42.0) (2026-09-10)


### Features

* **web:** complete settings administration ([#724](https://github.com/oaslananka/boardreadyops/issues/724)) ([f5f5b8d](https://github.com/oaslananka/boardreadyops/commit/f5f5b8dde3d0a464385450e4ac4634ba9dad2b80))

## [1.41.5](https://github.com/oaslananka/boardreadyops/compare/v1.41.4...v1.41.5) (2026-09-10)


### Bug Fixes

* **web:** polish billing copy and setup touch targets ([#722](https://github.com/oaslananka/boardreadyops/issues/722)) ([3548d5a](https://github.com/oaslananka/boardreadyops/commit/3548d5a64820ac844cdd32a88557dbb12d817a2b))

## [1.41.4](https://github.com/oaslananka/boardreadyops/compare/v1.41.3...v1.41.4) (2026-09-10)


### Bug Fixes

* **ci:** make UI audit gates reliable ([#720](https://github.com/oaslananka/boardreadyops/issues/720)) ([fd7c942](https://github.com/oaslananka/boardreadyops/commit/fd7c9422d3e5431c40facc5a06d813276d903a39))

## [1.41.3](https://github.com/oaslananka/boardreadyops/compare/v1.41.2...v1.41.3) (2026-09-09)


### Bug Fixes

* **ci:** skip lint-fast on release-please transients ([#718](https://github.com/oaslananka/boardreadyops/issues/718)) ([85db042](https://github.com/oaslananka/boardreadyops/commit/85db0423d21977b8f1f65efcee83c1ccd379661a))

## [1.41.2](https://github.com/oaslananka/boardreadyops/compare/v1.41.1...v1.41.2) (2026-09-09)


### Bug Fixes

* **core:** avoid code construction in process fixture ([#716](https://github.com/oaslananka/boardreadyops/issues/716)) ([40949de](https://github.com/oaslananka/boardreadyops/commit/40949deb23a2587927972404ba3a5c6c16dd286b))

## [1.41.1](https://github.com/oaslananka/boardreadyops/compare/v1.41.0...v1.41.1) (2026-09-09)


### Bug Fixes

* remediate OSV and Sonar findings ([#714](https://github.com/oaslananka/boardreadyops/issues/714)) ([f88d0b0](https://github.com/oaslananka/boardreadyops/commit/f88d0b082788e7e399263f505bfaa6e0a9b06858))

## [1.41.0](https://github.com/oaslananka/boardreadyops/compare/v1.40.1...v1.41.0) (2026-09-09)


### Features

* **cloud:** auto-probe repository setup after merge ([#706](https://github.com/oaslananka/boardreadyops/issues/706)) ([44b625a](https://github.com/oaslananka/boardreadyops/commit/44b625a1f703949330cd723d912fb4e28010125a))

## [1.40.1](https://github.com/oaslananka/boardreadyops/compare/v1.40.0...v1.40.1) (2026-09-08)


### Bug Fixes

* **cloud:** terminalize release prepare setup rejection ([#704](https://github.com/oaslananka/boardreadyops/issues/704)) ([6bceac2](https://github.com/oaslananka/boardreadyops/commit/6bceac2aa9e52b47df7c15a6c55c0a04b423455a))

## [1.40.0](https://github.com/oaslananka/boardreadyops/compare/v1.39.1...v1.40.0) (2026-09-08)


### Features

* **cloud:** wire durable release preparation ([#702](https://github.com/oaslananka/boardreadyops/issues/702)) ([908b832](https://github.com/oaslananka/boardreadyops/commit/908b8322195df013468a00ccf8fc7d1356f2609d))

## [1.39.1](https://github.com/oaslananka/boardreadyops/compare/v1.39.0...v1.39.1) (2026-09-08)


### Bug Fixes

* **cloud:** execute GitHub slash commands durably ([#697](https://github.com/oaslananka/boardreadyops/issues/697)) ([ac74b8e](https://github.com/oaslananka/boardreadyops/commit/ac74b8eadccbd3a3973477ad50a4bad053748814))
* **cloud:** keep Check Run actions within GitHub limits ([#693](https://github.com/oaslananka/boardreadyops/issues/693)) ([6163cc7](https://github.com/oaslananka/boardreadyops/commit/6163cc7e30bf6bfb6537293d81975dae1c515e12))
* **cloud:** stop unconfigured runs before dispatch ([#695](https://github.com/oaslananka/boardreadyops/issues/695)) ([e285059](https://github.com/oaslananka/boardreadyops/commit/e28505944637607c14872c88fe5ab14bac08a777))
* **cloud:** wire zero-touch setup actions ([#696](https://github.com/oaslananka/boardreadyops/issues/696)) ([eae2640](https://github.com/oaslananka/boardreadyops/commit/eae2640cc694cd0f378039118856405c6cc2b165))

## [1.39.0](https://github.com/oaslananka/boardreadyops/compare/v1.38.0...v1.39.0) (2026-09-08)


### Features

* **billing:** implement Stripe subscription entitlement projection (W19) ([#638](https://github.com/oaslananka/boardreadyops/issues/638)) ([3e4513b](https://github.com/oaslananka/boardreadyops/commit/3e4513b42fafe5917a532019c4e520e6db6d73c3))
* **bom:** supply-watch provider resilience and pricing snapshot (W11) ([#639](https://github.com/oaslananka/boardreadyops/issues/639)) ([12bc104](https://github.com/oaslananka/boardreadyops/commit/12bc10428f0221c40179308edde516a125c0b17a))
* **bom:** turn /parts into a real component inventory ([#667](https://github.com/oaslananka/boardreadyops/issues/667)) ([73718c7](https://github.com/oaslananka/boardreadyops/commit/73718c7c42a9cae1003429f6a6a6c12302cfd714))
* **cli:** render a human-readable release certificate on release verify ([#578](https://github.com/oaslananka/boardreadyops/issues/578)) ([5018566](https://github.com/oaslananka/boardreadyops/commit/501856615a323b163fd33d3a335af2b5e4040f1d))
* **cloud:** github capability model and safe mutation foundation (PR 1) ([#686](https://github.com/oaslananka/boardreadyops/issues/686)) ([e618967](https://github.com/oaslananka/boardreadyops/commit/e61896707899b09460cb829766b4076e3c133f86))
* **cloud:** let a tenant read their own audit log ([#679](https://github.com/oaslananka/boardreadyops/issues/679)) ([69f15c1](https://github.com/oaslananka/boardreadyops/commit/69f15c147977899ff1fa7078d3f8130653b426be))
* **cloud:** let a workspace have more than one person in it ([#677](https://github.com/oaslananka/boardreadyops/issues/677)) ([5c43423](https://github.com/oaslananka/boardreadyops/commit/5c43423bceb74c9b9db4c15619714aa91408f341))
* **cloud:** make /deliveries show and issue the guest links it names ([#672](https://github.com/oaslananka/boardreadyops/issues/672)) ([c0a289d](https://github.com/oaslananka/boardreadyops/commit/c0a289d5e16ef3b8adae9544dfa1283a6a1cdc62))
* **cloud:** one-click repository setup and remediation pr engine (PR 2) ([#687](https://github.com/oaslananka/boardreadyops/issues/687)) ([592923a](https://github.com/oaslananka/boardreadyops/commit/592923ac3397a1c51cdaa9f1efb7f38771fc8339))
* **cloud:** review and workflow-aware lifecycle webhooks and hooks ([#690](https://github.com/oaslananka/boardreadyops/issues/690)) ([19fd05f](https://github.com/oaslananka/boardreadyops/commit/19fd05f4c513f71f4ca9efc1baa6f0bbb238af1a))
* **core:** map findings to GitHub Check Run annotations (W15) ([#604](https://github.com/oaslananka/boardreadyops/issues/604)) ([e19304e](https://github.com/oaslananka/boardreadyops/commit/e19304e100602007b679424761ae91b389c995a9))
* **core:** show which release-diff items changed and fix an undercount bug ([#579](https://github.com/oaslananka/boardreadyops/issues/579)) ([1bbd169](https://github.com/oaslananka/boardreadyops/commit/1bbd1699fbc0ff7b0b4d8dc90b3f0202ccf6aae3))
* **core:** wire GitHub Check Run annotations end to end from findings ([#623](https://github.com/oaslananka/boardreadyops/issues/623)) ([9608455](https://github.com/oaslananka/boardreadyops/commit/96084551f1baf1a79ab2ac9bfc1460a7a28ad6f1))
* **db:** query which boards currently reference an MPN (W11) ([#611](https://github.com/oaslananka/boardreadyops/issues/611)) ([28c3931](https://github.com/oaslananka/boardreadyops/commit/28c393101e759eb2fd27410baba724ef85b0f811))
* **db:** thread the GitHub webhook delivery id onto release_runs (W29) ([#615](https://github.com/oaslananka/boardreadyops/issues/615)) ([6a2ae84](https://github.com/oaslananka/boardreadyops/commit/6a2ae8404aefcb1ae94999f47f2ff1c26c41df03))
* **evidence:** show the real evidence ledger instead of describing one ([#666](https://github.com/oaslananka/boardreadyops/issues/666)) ([1865346](https://github.com/oaslananka/boardreadyops/commit/18653464d797d26c331c9b345f81a6bc14d536fa))
* **governance:** add independent clean-room reproducible-build verification ([#593](https://github.com/oaslananka/boardreadyops/issues/593)) ([a3a0019](https://github.com/oaslananka/boardreadyops/commit/a3a0019e11c50f93ab3cbe5f2115f038617b4191))
* **governance:** canonical PASS/FAIL/CONDITIONAL/UNKNOWN decision vocabulary (W06) ([#602](https://github.com/oaslananka/boardreadyops/issues/602)) ([b1bd928](https://github.com/oaslananka/boardreadyops/commit/b1bd9286b47bc39f0c314881ce7979dd648e9b37))
* **kicad:** close W03 hostile-input size/DoS guard gap ([#625](https://github.com/oaslananka/boardreadyops/issues/625)) ([4df5df3](https://github.com/oaslananka/boardreadyops/commit/4df5df3650d0e0b9181549771c8774a21851cd50))
* **release:** add provenance fields to the generation manifest (W04) ([#612](https://github.com/oaslananka/boardreadyops/issues/612)) ([1f541fb](https://github.com/oaslananka/boardreadyops/commit/1f541fbcc4ecee82482300abfe8f7760d7fa91ce))
* **release:** classify worsened/improved findings in release diffs (W08) ([#608](https://github.com/oaslananka/boardreadyops/issues/608)) ([fd16684](https://github.com/oaslananka/boardreadyops/commit/fd16684380295d19005666f5088ea194ab92842e))
* **release:** signing-key rotation, revocation & trust-store model (W07) ([#603](https://github.com/oaslananka/boardreadyops/issues/603)) ([4bee976](https://github.com/oaslananka/boardreadyops/commit/4bee9768cc8af1528e7af2500ea360b08f0d5416))
* **release:** wire --trust-store into release verify CLI (W07) ([#605](https://github.com/oaslananka/boardreadyops/issues/605)) ([9bc607a](https://github.com/oaslananka/boardreadyops/commit/9bc607a9baa955549abc31134c2562d85b355645))
* **rules:** show the 44 checks the engine runs ([#676](https://github.com/oaslananka/boardreadyops/issues/676)) ([38c50a4](https://github.com/oaslananka/boardreadyops/commit/38c50a407928034bc109b9151464b06a1cc6bf7c))
* **web:** add authenticated Unlighthouse UI audits ([#629](https://github.com/oaslananka/boardreadyops/issues/629)) ([7cd6efe](https://github.com/oaslananka/boardreadyops/commit/7cd6efe9aa7af727e307cf4a9ca31c735da4e48b))
* **web:** add CSV/JSONL audit export formats and tamper-evidence digest ([#622](https://github.com/oaslananka/boardreadyops/issues/622)) ([0f53357](https://github.com/oaslananka/boardreadyops/commit/0f53357a7f1ab90773e2d08369f236931f0309a4))
* **web:** add dead-letter admin dashboard ([#635](https://github.com/oaslananka/boardreadyops/issues/635)) ([3016dee](https://github.com/oaslananka/boardreadyops/commit/3016deec7bff89aa221c2f28d1bf0da04247d6ff))
* **web:** enforce separation of duties on review approvals (W14) ([#610](https://github.com/oaslananka/boardreadyops/issues/610)) ([c6a486a](https://github.com/oaslananka/boardreadyops/commit/c6a486ae1c166274b1dd72f09a533764e90ac564))
* **web:** give the run readiness score its own copper accent ([#627](https://github.com/oaslananka/boardreadyops/issues/627)) ([49c28ec](https://github.com/oaslananka/boardreadyops/commit/49c28ec5fdce7d2ee7b6c711ed687575a85454af))
* **web:** migrate UI to Tailwind and shadcn design system ([#654](https://github.com/oaslananka/boardreadyops/issues/654)) ([abe5f8e](https://github.com/oaslananka/boardreadyops/commit/abe5f8ea27569cb707e3ada886fc28d2654f0918))
* **web:** premium UI — new brand, design system, and real data behind the settings and review surfaces ([#657](https://github.com/oaslananka/boardreadyops/issues/657)) ([899c39a](https://github.com/oaslananka/boardreadyops/commit/899c39ad5896e35fdaf0f79197cd4bb509930a66))
* **web:** premium UI — preset switcher, YAML highlighting, micro-interactions ([#656](https://github.com/oaslananka/boardreadyops/issues/656)) ([b7af0b2](https://github.com/oaslananka/boardreadyops/commit/b7af0b2ab6c58e926647627f2990167964c3015f))
* **web:** rate-limit failed bearer-token authentication attempts ([#620](https://github.com/oaslananka/boardreadyops/issues/620)) ([2f69f61](https://github.com/oaslananka/boardreadyops/commit/2f69f61e198208509ce4d2bf5f72da8823d4e599))
* **web:** refine premium product UI ([#633](https://github.com/oaslananka/boardreadyops/issues/633)) ([7b90cee](https://github.com/oaslananka/boardreadyops/commit/7b90ceea6263d9afad7fc2f48d4d193fce5911de))
* **web:** support GitHub Check Run annotations with pagination (W15) ([#598](https://github.com/oaslananka/boardreadyops/issues/598)) ([5d014b4](https://github.com/oaslananka/boardreadyops/commit/5d014b488ab53d3bd5e7ed36b4a6ba0ce7268715))
* **web:** systematize the brand mark's brass accent as a design token ([#626](https://github.com/oaslananka/boardreadyops/issues/626)) ([8a7d6b6](https://github.com/oaslananka/boardreadyops/commit/8a7d6b60e3da95bc3b272585385b691a15a46b19))


### Bug Fixes

* **action:** give the action the token its own defaults need ([#671](https://github.com/oaslananka/boardreadyops/issues/671)) ([7a72a8f](https://github.com/oaslananka/boardreadyops/commit/7a72a8f3f08d52c83c9ce36aef43249ceb7d7d2d))
* **ci:** bound production build cache growth ([#682](https://github.com/oaslananka/boardreadyops/issues/682)) ([19b0ff7](https://github.com/oaslananka/boardreadyops/commit/19b0ff7c117e9465be7fdfdc7e07b80f6ffc180c))
* **ci:** fail closed on stale cloud deploy topology ([#645](https://github.com/oaslananka/boardreadyops/issues/645)) ([01783d9](https://github.com/oaslananka/boardreadyops/commit/01783d9061f45be9912e3a270b4734f40bf759c5))
* **ci:** fix process cancellation test flakiness and resolve web code smells ([#655](https://github.com/oaslananka/boardreadyops/issues/655)) ([4ed1364](https://github.com/oaslananka/boardreadyops/commit/4ed1364093fb87c75328570fcfa277d580c43b77))
* **ci:** reset cloud-deploy checkout to origin/main instead of ff-only merge ([#651](https://github.com/oaslananka/boardreadyops/issues/651)) ([064a96c](https://github.com/oaslananka/boardreadyops/commit/064a96c092e4be4e5a72d17337e3fab2108920a4))
* **ci:** resolve remaining SonarQube regex-backtracking findings ([#583](https://github.com/oaslananka/boardreadyops/issues/583)) ([bf1ec3e](https://github.com/oaslananka/boardreadyops/commit/bf1ec3e8d17a292007c0c37ed2a4927f0ec2bdc7))
* **ci:** restore QA nightly browser and visual checks ([#647](https://github.com/oaslananka/boardreadyops/issues/647)) ([1ba315a](https://github.com/oaslananka/boardreadyops/commit/1ba315a6e0685fca614da8ef1d2f0b60dbb4a237))
* **ci:** retire superseded runtime images so the deploy host stops growing ([#670](https://github.com/oaslananka/boardreadyops/issues/670)) ([79c28d5](https://github.com/oaslananka/boardreadyops/commit/79c28d582702de28d6fb80f191619f082b84fd91))
* **ci:** stop cloud-deploy from building into a full disk ([#662](https://github.com/oaslananka/boardreadyops/issues/662)) ([56167cc](https://github.com/oaslananka/boardreadyops/commit/56167cc1fa1e83b6af41a83219be3d72e5fa4d0b))
* **cloud:** clear the SonarCloud and Codecov findings on this branch ([#668](https://github.com/oaslananka/boardreadyops/issues/668)) ([0aa7b50](https://github.com/oaslananka/boardreadyops/commit/0aa7b50133053b07d5cbad10981725cf9e729f48))
* **cloud:** drop the anchored alternation, and stop a test that could pass vacuously ([#669](https://github.com/oaslananka/boardreadyops/issues/669)) ([0d2862e](https://github.com/oaslananka/boardreadyops/commit/0d2862eea2295adc799dd206662ec2b79d67a59b))
* **cloud:** scope the v2 workspace API to the caller's own workspaces ([#659](https://github.com/oaslananka/boardreadyops/issues/659)) ([15a7f31](https://github.com/oaslananka/boardreadyops/commit/15a7f31dfd5e4514a3434e60ab4942f2f2cea79b))
* **contracts:** schema-by-schema security triage of runner-protocol .strict() (W02) ([#600](https://github.com/oaslananka/boardreadyops/issues/600)) ([f58cb50](https://github.com/oaslananka/boardreadyops/commit/f58cb5050bcf66769754cd6a24e11e350cdc025a))
* **core:** address CI/SonarQube follow-ups for release-diff detail ([#580](https://github.com/oaslananka/boardreadyops/issues/580)) ([aa55c7d](https://github.com/oaslananka/boardreadyops/commit/aa55c7dea9635b92be63cf96fa5fdeb9998e4381))
* **core:** combine sequential Array#push() calls and mark AuditReport fields readonly ([#585](https://github.com/oaslananka/boardreadyops/issues/585)) ([3d3e107](https://github.com/oaslananka/boardreadyops/commit/3d3e107fd087b80d5c95c9634a043ca05764ea6f))
* **core:** reduce cognitive complexity below SonarQube's threshold of 15 ([#584](https://github.com/oaslananka/boardreadyops/issues/584)) ([c157a88](https://github.com/oaslananka/boardreadyops/commit/c157a881106049f76aac2b806ab934e2efb03cf3))
* **core:** resolve SonarQube RELIABILITY findings (regex backtracking, Unicode APIs) ([#582](https://github.com/oaslananka/boardreadyops/issues/582)) ([4cd2c70](https://github.com/oaslananka/boardreadyops/commit/4cd2c70be10cd7df6b8ec4578f510c351524b23f))
* **db:** clean up fixture rows in artifact-deletion-store-postgres.test.ts ([#613](https://github.com/oaslananka/boardreadyops/issues/613)) ([9d60028](https://github.com/oaslananka/boardreadyops/commit/9d60028172a3f27c6b616af5fd5953d8438de477))
* **db:** resolve SonarCloud nested-ternary finding in priceBreaks parsing (W11) ([#642](https://github.com/oaslananka/boardreadyops/issues/642)) ([bb84613](https://github.com/oaslananka/boardreadyops/commit/bb846132cc3deaca121bb4e1df9a3e969d20ae97))
* **deps:** patch full OSV scan vulnerabilities ([#632](https://github.com/oaslananka/boardreadyops/issues/632)) ([a767cd2](https://github.com/oaslananka/boardreadyops/commit/a767cd201dfc3bfffebf0981b642221b678b3884))
* **docs:** clarify GitHub App permission updates ([#684](https://github.com/oaslananka/boardreadyops/issues/684)) ([aa516bd](https://github.com/oaslananka/boardreadyops/commit/aa516bd1f3e3ab71daf1013926846c9d2f042bbb))
* **docs:** correct 10 stale file references in the execution ledger, add a permanent guard ([#576](https://github.com/oaslananka/boardreadyops/issues/576)) ([bbd3f62](https://github.com/oaslananka/boardreadyops/commit/bbd3f6206b6d34c6aa231291e66042cf55b8df46))
* **docs:** generate the rule reference from the registry, not a copy of it ([#673](https://github.com/oaslananka/boardreadyops/issues/673)) ([b2ae2f1](https://github.com/oaslananka/boardreadyops/commit/b2ae2f120c0126f7cfcb60cd0ec4d4cb96717dac))
* **docs:** reject stale canary workflow pins ([#683](https://github.com/oaslananka/boardreadyops/issues/683)) ([026de21](https://github.com/oaslananka/boardreadyops/commit/026de21464ba86c6924ae48194a80d63b7b9a479))
* **docs:** unbreak docs-build, and say which token broke it ([#664](https://github.com/oaslananka/boardreadyops/issues/664)) ([253e540](https://github.com/oaslananka/boardreadyops/commit/253e540728cc0671e648a90e8ad716ba78352052))
* **governance:** add missing trailing newline to .mergify.yml ([#591](https://github.com/oaslananka/boardreadyops/issues/591)) ([93c5f6b](https://github.com/oaslananka/boardreadyops/commit/93c5f6be6ff498387ee1f2bd4374df6d2c2d965c))
* **governance:** harden Mergify ruleset integration ([#588](https://github.com/oaslananka/boardreadyops/issues/588)) ([2ffe792](https://github.com/oaslananka/boardreadyops/commit/2ffe792f1d93e6c935f2b8d04d3bc054062aa60f))
* **governance:** honest master spec provenance + reconciled W00 baseline ([#590](https://github.com/oaslananka/boardreadyops/issues/590)) ([9cec676](https://github.com/oaslananka/boardreadyops/commit/9cec6763d9646a22fb417aa5b76ee7162d6aa724))
* **governance:** regenerate NOTICE, correct false verify-baseline claim ([#592](https://github.com/oaslananka/boardreadyops/issues/592)) ([519896f](https://github.com/oaslananka/boardreadyops/commit/519896f61e790b9cb320e03d44d212e9a959375d))
* **governance:** warn on unrecognized webhook env-var names (W28) ([#601](https://github.com/oaslananka/boardreadyops/issues/601)) ([85df05f](https://github.com/oaslananka/boardreadyops/commit/85df05f2c1f3864f7a06b2cda6faf881b4d95935))
* **report:** show no-BOM-changes note when every BOM row is unchanged ([#581](https://github.com/oaslananka/boardreadyops/issues/581)) ([dac2411](https://github.com/oaslananka/boardreadyops/commit/dac241177042bec098e7f6d680af41ff979a68d0))
* **web:** drop non-interactive tabIndex flagged by SonarCloud (S6845) ([#636](https://github.com/oaslananka/boardreadyops/issues/636)) ([f8bb770](https://github.com/oaslananka/boardreadyops/commit/f8bb77028090ee996fcf091b042603d5b16f5c8a))
* **web:** give every control a 44px touch target, and clear the last two Sonar findings ([#660](https://github.com/oaslananka/boardreadyops/issues/660)) ([bfcad0f](https://github.com/oaslananka/boardreadyops/commit/bfcad0fd9744d4115e15ec04590a5dce344f3c33))
* **web:** give the selected PCB canvas marker a real visual state ([#628](https://github.com/oaslananka/boardreadyops/issues/628)) ([2665abd](https://github.com/oaslananka/boardreadyops/commit/2665abdc1f6a68f11c9c7bdb30f0d19eb8748d92))
* **web:** keep setup YAML rows stable ([#681](https://github.com/oaslananka/boardreadyops/issues/681)) ([dab9e0b](https://github.com/oaslananka/boardreadyops/commit/dab9e0b1320880ab20875841d779aea55a9fef25))
* **web:** rate limit operator token authentication ([#643](https://github.com/oaslananka/boardreadyops/issues/643)) ([6df0c1e](https://github.com/oaslananka/boardreadyops/commit/6df0c1e332df5424ee849790fe5359912baf7e7d))
* **web:** repair invisible diff-pill text and unlabeled installation fallback ([#652](https://github.com/oaslananka/boardreadyops/issues/652)) ([d231437](https://github.com/oaslananka/boardreadyops/commit/d23143747756d856f42fb5884f05a094fc55912e))
* **web:** return 404 for missing records, and clear the SonarCloud findings on [#657](https://github.com/oaslananka/boardreadyops/issues/657) ([#658](https://github.com/oaslananka/boardreadyops/issues/658)) ([ba57c4d](https://github.com/oaslananka/boardreadyops/commit/ba57c4d9eb284a97f16626fe3851119cb067ec5e))
* **web:** return 404 not 500 for unresolvable review ids without a database ([#618](https://github.com/oaslananka/boardreadyops/issues/618)) ([17f720b](https://github.com/oaslananka/boardreadyops/commit/17f720ba75e7b82fb15df445e98fd79ac4370b9c))
* **web:** stop seven pages scrolling sideways on phones and tablets ([#661](https://github.com/oaslananka/boardreadyops/issues/661)) ([82a691c](https://github.com/oaslananka/boardreadyops/commit/82a691cbad6e9d7447976840f41694448d09eb90))


### Performance

* **web:** benchmark run listing pagination ([#644](https://github.com/oaslananka/boardreadyops/issues/644)) ([bf95ebc](https://github.com/oaslananka/boardreadyops/commit/bf95ebc783c4ac056ebb6a08e5ee878cd787262c))

## [1.38.0](https://github.com/oaslananka/boardreadyops/compare/v1.37.0...v1.38.0) (2026-09-01)


### Features

* **cloud:** add order-independent decision fingerprint ([#572](https://github.com/oaslananka/boardreadyops/issues/572)) ([9451f07](https://github.com/oaslananka/boardreadyops/commit/9451f071b9ccb7e1b7dda18149f569fb32bf4ef0))
* **contracts:** add snapshot guard against silent public schema drift ([#568](https://github.com/oaslananka/boardreadyops/issues/568)) ([e514fb0](https://github.com/oaslananka/boardreadyops/commit/e514fb08c92a7fbb049fff80ed902ab1bb7ca03d))
* persistent agentic QA/E2E/a11y/visual audit infrastructure ([#563](https://github.com/oaslananka/boardreadyops/issues/563)) ([f45050e](https://github.com/oaslananka/boardreadyops/commit/f45050e873caed17fb984615d2ae344b410de03b))


### Bug Fixes

* **ci:** bump verified KiCad and Node.js patch baselines ([#566](https://github.com/oaslananka/boardreadyops/issues/566)) ([cf2ba5b](https://github.com/oaslananka/boardreadyops/commit/cf2ba5b673de452255b1d29fd39d5f9e5d44a58e))
* **ci:** point cloud-deploy.yml at the real production topology ([#550](https://github.com/oaslananka/boardreadyops/issues/550)) ([cfadd7c](https://github.com/oaslananka/boardreadyops/commit/cfadd7cf4975278b10fefa8828944820946603b1))
* **core:** strip a leading UTF-8 BOM when reading text files ([#575](https://github.com/oaslananka/boardreadyops/issues/575)) ([a8bce03](https://github.com/oaslananka/boardreadyops/commit/a8bce0365b5870202e8d0bf82d2998a0f5fa221f))
* **deps:** pin browserslist past GHSA high-severity advisory ([#567](https://github.com/oaslananka/boardreadyops/issues/567)) ([26aa9c7](https://github.com/oaslananka/boardreadyops/commit/26aa9c74bda8bd59aca725a0c3bda311c065a4bd))
* **deps:** pin mysql2 past GHSA-rgwj-5xj2-c3m3 ([#564](https://github.com/oaslananka/boardreadyops/issues/564)) ([0831efc](https://github.com/oaslananka/boardreadyops/commit/0831efcbc65a53b119f41f1f04af1e134b8829d2))
* **review:** accessible Dialog primitive, policy delete confirm, cancel reset ([#555](https://github.com/oaslananka/boardreadyops/issues/555)) ([85c4920](https://github.com/oaslananka/boardreadyops/commit/85c4920c088e809603af388d0ddee04ff24f4629))
* **review:** resolve quality gate findings, redos patterns, and complexity ([#552](https://github.com/oaslananka/boardreadyops/issues/552)) ([5939a1c](https://github.com/oaslananka/boardreadyops/commit/5939a1c136df39d99737cbaa5f9fc4ef288188d5))
* **review:** stop policy metrics overclaiming enforcement scope/state ([#556](https://github.com/oaslananka/boardreadyops/issues/556)) ([7676d86](https://github.com/oaslananka/boardreadyops/commit/7676d8666bde0a532f23e5d1a4e79f399bac2a85))
* **review:** UI/UX audit P0/P1 fixes — policy gate, discussion persistence, a11y, URL tabs ([#554](https://github.com/oaslananka/boardreadyops/issues/554)) ([f1a9a15](https://github.com/oaslananka/boardreadyops/commit/f1a9a1576248f6a92a02a263a20fb5306fd7122f))
* **web:** active nav state, duplicate H1s, count accuracy (P2 batch) ([#557](https://github.com/oaslananka/boardreadyops/issues/557)) ([8123c4f](https://github.com/oaslananka/boardreadyops/commit/8123c4fa8ca46be7ab150c1ab65c3d6a1ebd3ffe))
* **web:** add browser titles to settings pages missing them (P3-02) ([#560](https://github.com/oaslananka/boardreadyops/issues/560)) ([885a6e6](https://github.com/oaslananka/boardreadyops/commit/885a6e66ddd2ce90a6228bda5043da8eeb004114))
* **web:** dedupe run page generateMetadata (SonarCloud duplication gate) ([#562](https://github.com/oaslananka/boardreadyops/issues/562)) ([78d642f](https://github.com/oaslananka/boardreadyops/commit/78d642fba39288519cfb12dfa4d746f571657fa4))
* **web:** fake search hint, run repo link, missing 404 H1s (P2 batch) ([#558](https://github.com/oaslananka/boardreadyops/issues/558)) ([1873a59](https://github.com/oaslananka/boardreadyops/commit/1873a59193d226ad9699fe7c37022ae9ecc4c108))
* **web:** give run sub-pages section-specific browser titles (P3-04) ([#561](https://github.com/oaslananka/boardreadyops/issues/561)) ([e674849](https://github.com/oaslananka/boardreadyops/commit/e674849008a15333d62eebdbb5e2f7a16961279f))
* **web:** persist sidebar collapse state across navigation ([#559](https://github.com/oaslananka/boardreadyops/issues/559)) ([8674f74](https://github.com/oaslananka/boardreadyops/commit/8674f7478a536a942b63827690589cf104762dcb))

## [1.37.0](https://github.com/oaslananka/boardreadyops/compare/v1.36.0...v1.37.0) (2026-08-30)


### Features

* **storage:** preview artifact expiry candidates ([#542](https://github.com/oaslananka/boardreadyops/issues/542)) ([a6a32e7](https://github.com/oaslananka/boardreadyops/commit/a6a32e7161304cdec5b08c7921e822efa1c15a6d))


### Bug Fixes

* **governance:** sync merge gates with live ruleset ([#541](https://github.com/oaslananka/boardreadyops/issues/541)) ([b2b4c9f](https://github.com/oaslananka/boardreadyops/commit/b2b4c9fac00a01ac3926cdf43c00a6f5a4a99597))
* **web:** expose trust destination in landing nav ([#540](https://github.com/oaslananka/boardreadyops/issues/540)) ([0371cb3](https://github.com/oaslananka/boardreadyops/commit/0371cb3ae06e5f869477c1246ce4cb95164f8c2e))

## [1.36.0](https://github.com/oaslananka/boardreadyops/compare/v1.35.0...v1.36.0) (2026-08-30)


### Features

* **docs:** add agent discovery surfaces ([#536](https://github.com/oaslananka/boardreadyops/issues/536)) ([4ca4b65](https://github.com/oaslananka/boardreadyops/commit/4ca4b65b65517f3a0fd10bb7dc02f42a576b3862))
* **docs:** add agent-aware edge negotiation ([#539](https://github.com/oaslananka/boardreadyops/issues/539)) ([45f5132](https://github.com/oaslananka/boardreadyops/commit/45f5132f28f7b423565caa8a522430d62c3a18df))
* **marketplace:** prepare GitHub Marketplace listing, webhook intake, and legal documentation ([#524](https://github.com/oaslananka/boardreadyops/issues/524)) ([d3b63cd](https://github.com/oaslananka/boardreadyops/commit/d3b63cd04718cd723856f5e56a0da4ceeaa7ece1))
* **web:** add public agent discovery and SEO metadata ([#535](https://github.com/oaslananka/boardreadyops/issues/535)) ([d8aa8d0](https://github.com/oaslananka/boardreadyops/commit/d8aa8d092e048f0687d8db4fb2a0098710eb5079))


### Bug Fixes

* **ci:** avoid Windows toolchain shell injection ([#532](https://github.com/oaslananka/boardreadyops/issues/532)) ([da4df1f](https://github.com/oaslananka/boardreadyops/commit/da4df1f25a7ff699a3261421202cc6dd481329c1))
* **ci:** honor full production soak duration ([#533](https://github.com/oaslananka/boardreadyops/issues/533)) ([40b6220](https://github.com/oaslananka/boardreadyops/commit/40b62202356c7191c758682795b210c8eff74048))
* **ci:** repair Mergify file label rules ([#531](https://github.com/oaslananka/boardreadyops/issues/531)) ([bd88079](https://github.com/oaslananka/boardreadyops/commit/bd8807963fffa3c5383d31bedfbbd455a14acc7b))
* **cloud:** enforce Marketplace cancellation lifecycle ([46d2bca](https://github.com/oaslananka/boardreadyops/commit/46d2bcadc8698c9fe705f4253a3e0a79ce6812fd))
* **docs:** align Marketplace permission model ([#530](https://github.com/oaslananka/boardreadyops/issues/530)) ([16d94de](https://github.com/oaslananka/boardreadyops/commit/16d94dee13d5fe48a716bfcc6efa90d5531e7ef7))
* **review:** persist governance state and harden approval decisions ([#527](https://github.com/oaslananka/boardreadyops/issues/527)) ([2911a14](https://github.com/oaslananka/boardreadyops/commit/2911a1436781017972eaf8c425c7b85a9c74ebd9))
* **web:** align governance copy with evidence model ([#528](https://github.com/oaslananka/boardreadyops/issues/528)) ([0b77922](https://github.com/oaslananka/boardreadyops/commit/0b77922edf3e31be9368024e8ac1c8224f813718))

## [1.35.0](https://github.com/oaslananka/boardreadyops/compare/v1.34.0...v1.35.0) (2026-08-27)


### Features

* **core:** look up component lifecycle through Nexar under customer credentials ([#495](https://github.com/oaslananka/boardreadyops/issues/495)) ([727a468](https://github.com/oaslananka/boardreadyops/commit/727a4682e6c789b0a7b462d6808c9acfb6fc1100))
* **core:** resolve component intelligence per installation ([#492](https://github.com/oaslananka/boardreadyops/issues/492)) ([a2fa189](https://github.com/oaslananka/boardreadyops/commit/a2fa1899d16ac21e96e53611030434cd71c7026c))
* **core:** run the supply watch pass on a schedule, gated by the plan ([#490](https://github.com/oaslananka/boardreadyops/issues/490)) ([30edd36](https://github.com/oaslananka/boardreadyops/commit/30edd368624961f03b9c8efb338f70745d50e3e8))
* **core:** store per-installation provider credentials, encrypted at rest ([#493](https://github.com/oaslananka/boardreadyops/issues/493)) ([debc6ae](https://github.com/oaslananka/boardreadyops/commit/debc6ae90a2f27c79ec9bae094edeb0d59a6b643))
* **governance:** persist and enforce organization review policies ([#520](https://github.com/oaslananka/boardreadyops/issues/520)) ([0fbbb5c](https://github.com/oaslananka/boardreadyops/commit/0fbbb5c00bf62bd0660569041bb3eb379ecd6da1))
* **report:** answer the question the run page was opened to answer ([#499](https://github.com/oaslananka/boardreadyops/issues/499)) ([c54bed6](https://github.com/oaslananka/boardreadyops/commit/c54bed6b1c9861e7ac312663d2b687d2c3d3160d))
* **report:** give customers a dashboard of the repositories being watched ([#498](https://github.com/oaslananka/boardreadyops/issues/498)) ([9dcbee5](https://github.com/oaslananka/boardreadyops/commit/9dcbee530c8a8f824af349b7b2efe0ff1e749dd6))
* **report:** give the ledger a daylight palette ([#508](https://github.com/oaslananka/boardreadyops/issues/508)) ([d239fee](https://github.com/oaslananka/boardreadyops/commit/d239fee046d1c448f7f8c9f82083e2366cf73d0b))
* **report:** let customers supply their own component provider credentials ([#496](https://github.com/oaslananka/boardreadyops/issues/496)) ([7c583a6](https://github.com/oaslananka/boardreadyops/commit/7c583a620846c386b6c10dbcd12722a1d7e4da8a))
* **report:** say it in plain words, and put the spacing back on the scale ([#500](https://github.com/oaslananka/boardreadyops/issues/500)) ([fb324a6](https://github.com/oaslananka/boardreadyops/commit/fb324a6c26675c807b28ab81d3d6b91ad1d75406))
* **review:** add the missing finding-assignment UI control ([#521](https://github.com/oaslananka/boardreadyops/issues/521)) ([f2fa98c](https://github.com/oaslananka/boardreadyops/commit/f2fa98ca97ea884d7ca0ff31a226aa649a58b6fb))
* **review:** Hardware Review & Evidence OS ([#518](https://github.com/oaslananka/boardreadyops/issues/518)) ([411fbf4](https://github.com/oaslananka/boardreadyops/commit/411fbf4aae71ef0636a72f8e6533fac5dd14a22b))
* **web:** Foundry Editorial product redesign ([#523](https://github.com/oaslananka/boardreadyops/issues/523)) ([f35addc](https://github.com/oaslananka/boardreadyops/commit/f35addcd19faef1118774552ac2b9be2b0074748))


### Bug Fixes

* **billing:** close timing-unsafe Stripe signature check merged in [#518](https://github.com/oaslananka/boardreadyops/issues/518) ([#519](https://github.com/oaslananka/boardreadyops/issues/519)) ([fdffd5a](https://github.com/oaslananka/boardreadyops/commit/fdffd5aa26c889c50cceb2eaa0572de695918041))
* **ci:** admit a quarantined release instead of failing the whole task ([#510](https://github.com/oaslananka/boardreadyops/issues/510)) ([e7d0647](https://github.com/oaslananka/boardreadyops/commit/e7d0647097b2860c74caf8eb363355a73df89c94))
* **core:** stop rescheduling a reconciliation item past its attempt budget ([#506](https://github.com/oaslananka/boardreadyops/issues/506)) ([e68e851](https://github.com/oaslananka/boardreadyops/commit/e68e851f29c21b149d16dbe9369b5c0746bad28d))
* **db:** fix a review-creation bug that made new reviews impossible ([#522](https://github.com/oaslananka/boardreadyops/issues/522)) ([19cdc00](https://github.com/oaslananka/boardreadyops/commit/19cdc001015d6e0ef333ec533f01d2f22c6f217e))
* **report:** finish the copy pass the first one left half done ([#504](https://github.com/oaslananka/boardreadyops/issues/504)) ([356d9d6](https://github.com/oaslananka/boardreadyops/commit/356d9d6b88b6df9ffab4006413cc67988ce08a20))
* **report:** give a signed-in reader a way into their dashboard ([#503](https://github.com/oaslananka/boardreadyops/issues/503)) ([96776cd](https://github.com/oaslananka/boardreadyops/commit/96776cd83e7d1a553a71a94f93476c8e1cd36858))
* **report:** rewrite the copy on the screens nobody curls ([#507](https://github.com/oaslananka/boardreadyops/issues/507)) ([c1f477b](https://github.com/oaslananka/boardreadyops/commit/c1f477b76f87da62ee206be41a328b8b94407a43))
* **report:** rewrite the footer that sits under every page ([#505](https://github.com/oaslananka/boardreadyops/issues/505)) ([ae3eacc](https://github.com/oaslananka/boardreadyops/commit/ae3eacc0936959908e00adaf962523dba203e1fa))
* **report:** show signed-in state on the landing page ([#497](https://github.com/oaslananka/boardreadyops/issues/497)) ([25cdd28](https://github.com/oaslananka/boardreadyops/commit/25cdd28e85882dc89a975c08bf43c546998b9d4a))
* standalone Docker image was silently missing pg ([#517](https://github.com/oaslananka/boardreadyops/issues/517)) ([278a570](https://github.com/oaslananka/boardreadyops/commit/278a570c7e89a454ac942f24acfc90e1c6c5db0b))

## [1.34.0](https://github.com/oaslananka/boardreadyops/compare/v1.33.0...v1.34.0) (2026-08-25)


### Features

* board identity, BOM snapshots, and continuous supply watch ([#480](https://github.com/oaslananka/boardreadyops/issues/480)) ([0010b8f](https://github.com/oaslananka/boardreadyops/commit/0010b8ffeecfcb5723928f1fafabeae4de2bd7dc))
* **cloud:** add production readiness soak monitor ([#466](https://github.com/oaslananka/boardreadyops/issues/466)) ([113d57c](https://github.com/oaslananka/boardreadyops/commit/113d57cf7a1b9936f820d44e3c040beb81242af9))
* **core:** meter supply watch enrolment against the plan ([#489](https://github.com/oaslananka/boardreadyops/issues/489)) ([b35a0d6](https://github.com/oaslananka/boardreadyops/commit/b35a0d60054ddc7eab026145e3abf6ba4a53b2d9))
* deliver premium product UI experience ([#475](https://github.com/oaslananka/boardreadyops/issues/475)) ([92b194a](https://github.com/oaslananka/boardreadyops/commit/92b194ad7310c114284b03645bd2a5f519901fb1))
* **docs:** brand the canonical documentation site ([#474](https://github.com/oaslananka/boardreadyops/issues/474)) ([715b3c1](https://github.com/oaslananka/boardreadyops/commit/715b3c14a834d346359190952b47ee4ff1bf01eb))
* **release:** authorize dashboard viewers so private runs are reachable ([#481](https://github.com/oaslananka/boardreadyops/issues/481)) ([1fc4f46](https://github.com/oaslananka/boardreadyops/commit/1fc4f46976b34d9f9c5dcec812297da36631b443))
* unify premium product experience ([#469](https://github.com/oaslananka/boardreadyops/issues/469)) ([94326b0](https://github.com/oaslananka/boardreadyops/commit/94326b0feade133ad773a82b101ccbdc54893967))
* **web:** add terminal circuit-board marketing landing page ([#468](https://github.com/oaslananka/boardreadyops/issues/468)) ([a5399d4](https://github.com/oaslananka/boardreadyops/commit/a5399d4a3fe68617e12b4f5b58da3491e6754f22))


### Bug Fixes

* **ci:** align Mergify queue and merge conditions ([#472](https://github.com/oaslananka/boardreadyops/issues/472)) ([fd02e60](https://github.com/oaslananka/boardreadyops/commit/fd02e601fd5a9c46839621485ec14791a493aa46))
* **ci:** force serial Mergify in-place checks ([#473](https://github.com/oaslananka/boardreadyops/issues/473)) ([f1abda9](https://github.com/oaslananka/boardreadyops/commit/f1abda9f5e1616e655c24ba547d991793054701d))
* **ci:** make Mergify queue checks single-step ([#470](https://github.com/oaslananka/boardreadyops/issues/470)) ([2d99fee](https://github.com/oaslananka/boardreadyops/commit/2d99fee50c186688b2a84d624cef73cbb57f483e))
* **core:** complete Check Runs for terminal runs that never reported ([#483](https://github.com/oaslananka/boardreadyops/issues/483)) ([5e19ec0](https://github.com/oaslananka/boardreadyops/commit/5e19ec00186263362cb5bf7ec0066e1a4dbd020b))
* **core:** let a signed result correct a verdict that was only inferred ([#484](https://github.com/oaslananka/boardreadyops/issues/484)) ([d4edd2c](https://github.com/oaslananka/boardreadyops/commit/d4edd2cc0549039d6b92452b0d483652182c5be9))
* **core:** stop blanking installation identity, and make db:migrate run on Windows ([#488](https://github.com/oaslananka/boardreadyops/issues/488)) ([7d0792b](https://github.com/oaslananka/boardreadyops/commit/7d0792ba09d700fcf78bd2a63d1cb115f8cb2ef4))
* **report:** show sign-in state in every navigation bar ([#482](https://github.com/oaslananka/boardreadyops/issues/482)) ([01cf6d5](https://github.com/oaslananka/boardreadyops/commit/01cf6d52a20a4c725ac57995f45b8016401e0c51))
* **test:** honor fixture runRules in unit helpers ([#471](https://github.com/oaslananka/boardreadyops/issues/471)) ([a1d7aa7](https://github.com/oaslananka/boardreadyops/commit/a1d7aa7d6f3bffdd299d89a8582bd80502da4e2a))
* use typed error for invalid environment values ([#476](https://github.com/oaslananka/boardreadyops/issues/476)) ([0aa398c](https://github.com/oaslananka/boardreadyops/commit/0aa398c020754309191cf16a1b0ccc216771c7f9))

## [1.33.0](https://github.com/oaslananka/boardreadyops/compare/v1.32.1...v1.33.0) (2026-08-22)


### Features

* add PR-native hardware change impact v1 ([#464](https://github.com/oaslananka/boardreadyops/issues/464)) ([6674db5](https://github.com/oaslananka/boardreadyops/commit/6674db5911ed317026713ee61455b524fb25be14))

## [1.32.1](https://github.com/oaslananka/boardreadyops/compare/v1.32.0...v1.32.1) (2026-08-22)


### Bug Fixes

* **core:** simplify release artifact collection ([#462](https://github.com/oaslananka/boardreadyops/issues/462)) ([9fbf080](https://github.com/oaslananka/boardreadyops/commit/9fbf080919ec4b095e085545ac87f80c3e12b9d9))

## [1.32.0](https://github.com/oaslananka/boardreadyops/compare/v1.31.6...v1.32.0) (2026-08-21)


### Features

* **cloud:** add production maintenance service ([#457](https://github.com/oaslananka/boardreadyops/issues/457)) ([202f4b3](https://github.com/oaslananka/boardreadyops/commit/202f4b30a3358351f8d95824594c5dd111e934c9))


### Bug Fixes

* **ci:** bind target SHA in Actions OIDC audience ([#454](https://github.com/oaslananka/boardreadyops/issues/454)) ([a3fd3bf](https://github.com/oaslananka/boardreadyops/commit/a3fd3bf471e54ba3bc65338d8a9f41bbfceccc7d))
* **ci:** keep maintenance contract portable ([#460](https://github.com/oaslananka/boardreadyops/issues/460)) ([03cae04](https://github.com/oaslananka/boardreadyops/commit/03cae04cb420067240008218f63e0364eb185181))
* **ci:** make Renovate validation hermetic ([#459](https://github.com/oaslananka/boardreadyops/issues/459)) ([35419cc](https://github.com/oaslananka/boardreadyops/commit/35419cc87adbb00909d6f8ce2bd7f85671eb8d71))
* **core:** trust scoped production checkout ([#458](https://github.com/oaslananka/boardreadyops/issues/458)) ([eadca80](https://github.com/oaslananka/boardreadyops/commit/eadca803c023e9caeb972bd90fdc2e4bd6b9133e))

## [1.31.6](https://github.com/oaslananka/boardreadyops/compare/v1.31.5...v1.31.6) (2026-08-19)


### Bug Fixes

* **deps:** make Renovate store isolation hermetic ([#436](https://github.com/oaslananka/boardreadyops/issues/436)) ([f41d620](https://github.com/oaslananka/boardreadyops/commit/f41d620fe9f69ef27ae148d4d99576cf5b975e63))
* **deps:** stabilize Renovate CI runtime ([#438](https://github.com/oaslananka/boardreadyops/issues/438)) ([3e790e0](https://github.com/oaslananka/boardreadyops/commit/3e790e09e6d3c2e5b219029c627a00481b0bb939))

## [1.31.5](https://github.com/oaslananka/boardreadyops/compare/v1.31.4...v1.31.5) (2026-08-19)


### Bug Fixes

* **deps:** isolate Renovate pnpm store ([#435](https://github.com/oaslananka/boardreadyops/issues/435)) ([6b10f95](https://github.com/oaslananka/boardreadyops/commit/6b10f953c6f0a1167b445b1219c862f9c363aacd))
* **deps:** keep Renovate updates deterministic ([#433](https://github.com/oaslananka/boardreadyops/issues/433)) ([536ef54](https://github.com/oaslananka/boardreadyops/commit/536ef5475fc47963bd82aacce6396a95e00c660c))

## [1.31.4](https://github.com/oaslananka/boardreadyops/compare/v1.31.3...v1.31.4) (2026-08-19)


### Bug Fixes

* **cloud:** retire stale production origin defaults ([#427](https://github.com/oaslananka/boardreadyops/issues/427)) ([6bd0c5b](https://github.com/oaslananka/boardreadyops/commit/6bd0c5b968236636a21d1f1a6f6212a7da1c9844))

## [1.31.3](https://github.com/oaslananka/boardreadyops/compare/v1.31.2...v1.31.3) (2026-08-18)


### Bug Fixes

* **cloud:** keep pg external in runtime bundles ([#423](https://github.com/oaslananka/boardreadyops/issues/423)) ([9c7c1b4](https://github.com/oaslananka/boardreadyops/commit/9c7c1b4a17d824bf6280b15ca4655b75fd1ef829))

## [1.31.2](https://github.com/oaslananka/boardreadyops/compare/v1.31.1...v1.31.2) (2026-08-18)


### Bug Fixes

* **ci:** speed up clean-tree content scans ([#413](https://github.com/oaslananka/boardreadyops/issues/413)) ([1a6631b](https://github.com/oaslananka/boardreadyops/commit/1a6631b125afc00ab518e7f98358c11d4bb6e2d9))

## [1.31.1](https://github.com/oaslananka/boardreadyops/compare/v1.31.0...v1.31.1) (2026-08-17)


### Bug Fixes

* **deps:** update dependency next to v16.2.12 ([#405](https://github.com/oaslananka/boardreadyops/issues/405)) ([7e08e2f](https://github.com/oaslananka/boardreadyops/commit/7e08e2fd9bead284ef5c8b9ab9549bd4d281cd78))

## [1.31.0](https://github.com/oaslananka/boardreadyops/compare/v1.30.3...v1.31.0) (2026-08-17)


### Features

* **core:** persist artifact evidence metadata ([#391](https://github.com/oaslananka/boardreadyops/issues/391)) ([e1acd38](https://github.com/oaslananka/boardreadyops/commit/e1acd3836fbfa829d6b9e926896b5a177a54bade))
* **core:** surface artifact deletion lifecycle ([#360](https://github.com/oaslananka/boardreadyops/issues/360)) ([1f080b8](https://github.com/oaslananka/boardreadyops/commit/1f080b86d3b66cd8c519577563a71b7ba30adc88)), closes [#26](https://github.com/oaslananka/boardreadyops/issues/26)
* **report:** link dashboard to GitHub Actions runs ([#358](https://github.com/oaslananka/boardreadyops/issues/358)) ([e58fcdb](https://github.com/oaslananka/boardreadyops/commit/e58fcdbfe43208a6614882100a0f17ee064b2f8a))


### Bug Fixes

* **ci:** fail pre-push checks closed ([#397](https://github.com/oaslananka/boardreadyops/issues/397)) ([df7723c](https://github.com/oaslananka/boardreadyops/commit/df7723c632b6d522a1811eff0981ffa995272f05))
* **ci:** force Mergify in-place queue checks ([#366](https://github.com/oaslananka/boardreadyops/issues/366)) ([e2a346c](https://github.com/oaslananka/boardreadyops/commit/e2a346cf5fa7e1770714406b26eca0e5cec3f734))
* **ci:** isolate source guards from mutation runs ([#407](https://github.com/oaslananka/boardreadyops/issues/407)) ([aadfa8a](https://github.com/oaslananka/boardreadyops/commit/aadfa8a3401a6a0061ebb0f60cb0d43529f28313))
* **ci:** reduce compatibility drift complexity ([#372](https://github.com/oaslananka/boardreadyops/issues/372)) ([d25671b](https://github.com/oaslananka/boardreadyops/commit/d25671b6e2b55d2674954a9d6128b859475086e5))
* **ci:** reduce i18n check complexity ([#373](https://github.com/oaslananka/boardreadyops/issues/373)) ([ff9d203](https://github.com/oaslananka/boardreadyops/commit/ff9d203a485cb746797d49f1c103374363c46bac))
* **ci:** reduce synthetic canary complexity ([#386](https://github.com/oaslananka/boardreadyops/issues/386)) ([2c47cc6](https://github.com/oaslananka/boardreadyops/commit/2c47cc6917dd0e490be03a3851327467988a34cf))
* **ci:** reduce worker fleet load complexity ([#374](https://github.com/oaslananka/boardreadyops/issues/374)) ([505a686](https://github.com/oaslananka/boardreadyops/commit/505a6869811d23ec85de8e4fe03d53e3bb29a789))
* **ci:** regenerate dependency artifacts in Renovate ([#406](https://github.com/oaslananka/boardreadyops/issues/406)) ([341098e](https://github.com/oaslananka/boardreadyops/commit/341098e324612c6282ff84b7e6ab5b7e0c996a12))
* **ci:** remediate Sonar and Mergify findings ([#364](https://github.com/oaslananka/boardreadyops/issues/364)) ([3ee4b08](https://github.com/oaslananka/boardreadyops/commit/3ee4b08e46e61105125315a6bff662f24a301f51))
* **ci:** resolve npm pack via Node installation ([#367](https://github.com/oaslananka/boardreadyops/issues/367)) ([48f9a9d](https://github.com/oaslananka/boardreadyops/commit/48f9a9dd74b34284bce534df318b89e779f81b8f))
* **ci:** retry transient Corepack bootstrap ([#356](https://github.com/oaslananka/boardreadyops/issues/356)) ([2d6a8ca](https://github.com/oaslananka/boardreadyops/commit/2d6a8ca0668c1a939fb8a4ecca29b4835340628b))
* **ci:** simplify npm pack metadata branching ([#399](https://github.com/oaslananka/boardreadyops/issues/399)) ([9e6a3e7](https://github.com/oaslananka/boardreadyops/commit/9e6a3e70d293e6fe4944a63968e790cafb4ac0e2))
* **cli:** keep fix plan sorting immutable ([#394](https://github.com/oaslananka/boardreadyops/issues/394)) ([a506d10](https://github.com/oaslananka/boardreadyops/commit/a506d10262cece22ee8fd38106bceba191c104fa))
* **cli:** reduce DNP fix planning complexity ([#369](https://github.com/oaslananka/boardreadyops/issues/369)) ([4024ac6](https://github.com/oaslananka/boardreadyops/commit/4024ac69562069837da0049cd4b315b835fad144))
* **cli:** reduce run command complexity ([#375](https://github.com/oaslananka/boardreadyops/issues/375)) ([46d13ff](https://github.com/oaslananka/boardreadyops/commit/46d13ff7df0f307e83f1b6c6a0cf6654615c48f1))
* **core:** keep pcb area sorting immutable ([#396](https://github.com/oaslananka/boardreadyops/issues/396)) ([711a152](https://github.com/oaslananka/boardreadyops/commit/711a152e5f93d320a04fb489b69528683cc87e4b))
* **core:** keep release file sorting immutable ([#401](https://github.com/oaslananka/boardreadyops/issues/401)) ([c922131](https://github.com/oaslananka/boardreadyops/commit/c92213115d73c8d8e8286f6cbf10a278b7c3f122))
* **core:** keep runner fleet sorting immutable ([#393](https://github.com/oaslananka/boardreadyops/issues/393)) ([4065c7f](https://github.com/oaslananka/boardreadyops/commit/4065c7fe680580fdcd09f9c16f34a4bcae26dbde))
* **core:** keep sexpr stack traversal immutable ([#395](https://github.com/oaslananka/boardreadyops/issues/395)) ([918fcb8](https://github.com/oaslananka/boardreadyops/commit/918fcb86ef30849bdcf55ead4acb24c88e0af330))
* **core:** preserve verified runner artifacts ([#359](https://github.com/oaslananka/boardreadyops/issues/359)) ([4757691](https://github.com/oaslananka/boardreadyops/commit/47576913888889ab2e6d46bdcf0cd278ad4910d8)), closes [#26](https://github.com/oaslananka/boardreadyops/issues/26)
* **core:** reduce artifact capability complexity ([#380](https://github.com/oaslananka/boardreadyops/issues/380)) ([b781ca5](https://github.com/oaslananka/boardreadyops/commit/b781ca51486349a47900426d04da2ec9b622757f))
* **core:** reduce artifact stream complexity ([#381](https://github.com/oaslananka/boardreadyops/issues/381)) ([593e778](https://github.com/oaslananka/boardreadyops/commit/593e778eea072850cf998a674f67c085f11a3824))
* **core:** reduce artifact upload complexity ([#379](https://github.com/oaslananka/boardreadyops/issues/379)) ([fe04596](https://github.com/oaslananka/boardreadyops/commit/fe0459623278d98d5747317ec1f7cdca4c299dd9))
* **core:** reduce BOM MPN fix complexity ([#384](https://github.com/oaslananka/boardreadyops/issues/384)) ([d4b99e1](https://github.com/oaslananka/boardreadyops/commit/d4b99e12c84ee13f9f8a9d860ce3af88c64940d6))
* **core:** reduce check-run reconciliation complexity ([#382](https://github.com/oaslananka/boardreadyops/issues/382)) ([075b330](https://github.com/oaslananka/boardreadyops/commit/075b33039c480f5a984536125a0b5e2ac6136670))
* **core:** reduce lifecycle executor complexity ([#371](https://github.com/oaslananka/boardreadyops/issues/371)) ([2df087b](https://github.com/oaslananka/boardreadyops/commit/2df087bed5699f375f1b4a8eea52f39f7c51bfa0))
* **core:** reduce repository setup complexity ([#378](https://github.com/oaslananka/boardreadyops/issues/378)) ([e0d47b5](https://github.com/oaslananka/boardreadyops/commit/e0d47b53d6fbb622aa4d6b06e8bf60b5ecfb80ae))
* **core:** reduce repository setup probe complexity ([#385](https://github.com/oaslananka/boardreadyops/issues/385)) ([0eaa50c](https://github.com/oaslananka/boardreadyops/commit/0eaa50c0913a918f4e6b72a31596560c5c8459bf))
* **core:** reduce result route complexity ([#387](https://github.com/oaslananka/boardreadyops/issues/387)) ([ad9f6af](https://github.com/oaslananka/boardreadyops/commit/ad9f6af93a13f95810131a59b7b443da7b92e14f))
* **core:** reduce run summary complexity ([#370](https://github.com/oaslananka/boardreadyops/issues/370)) ([27dbc18](https://github.com/oaslananka/boardreadyops/commit/27dbc18056ca1d6f32fcc1efb5e8cc9c16c0b0bc))
* **core:** reduce runner claim complexity ([#376](https://github.com/oaslananka/boardreadyops/issues/376)) ([94a2a61](https://github.com/oaslananka/boardreadyops/commit/94a2a61c51bd31fee805848ca1563e371556d4d7))
* **core:** reduce runner worker complexity ([#383](https://github.com/oaslananka/boardreadyops/issues/383)) ([9aa6860](https://github.com/oaslananka/boardreadyops/commit/9aa68605b524406d6485134189a6da6c5acd7eb4))
* **core:** reduce setup probe callback complexity ([#368](https://github.com/oaslananka/boardreadyops/issues/368)) ([ae00c9d](https://github.com/oaslananka/boardreadyops/commit/ae00c9d6d542bcb6d7a8996b4175b04d3ba74941))
* **core:** reduce Sonar complexity in core parsers ([#365](https://github.com/oaslananka/boardreadyops/issues/365)) ([49b1e83](https://github.com/oaslananka/boardreadyops/commit/49b1e83cfd16b2a20d9d8c6dc85178b3dac4b06d))
* **core:** reduce webhook lifecycle complexity ([#377](https://github.com/oaslananka/boardreadyops/issues/377)) ([734a8e9](https://github.com/oaslananka/boardreadyops/commit/734a8e90b1e69d192baf9e3e1f22e644b6e5d17f))
* **core:** simplify runner request text comparison ([#400](https://github.com/oaslananka/boardreadyops/issues/400)) ([0a4dea9](https://github.com/oaslananka/boardreadyops/commit/0a4dea91380760d8a69885c8ffdb262cd0f450fc))
* **core:** simplify STM32 designator fallback ([#398](https://github.com/oaslananka/boardreadyops/issues/398)) ([d661c44](https://github.com/oaslananka/boardreadyops/commit/d661c44d6c1eda7a3274114a082c1f9023f8f4b7))
* **core:** use semantic live status output ([#392](https://github.com/oaslananka/boardreadyops/issues/392)) ([10d5248](https://github.com/oaslananka/boardreadyops/commit/10d524874cc635d3d32cd288ac31778944bf7b14))
* **deps:** patch deepmerge-ts in Prisma config ([#409](https://github.com/oaslananka/boardreadyops/issues/409)) ([7d3e2d5](https://github.com/oaslananka/boardreadyops/commit/7d3e2d5104e64c9f078318efbbd257f48fb85d11))
* **deps:** remove vulnerable extract-zip path ([#408](https://github.com/oaslananka/boardreadyops/issues/408)) ([800ebcd](https://github.com/oaslananka/boardreadyops/commit/800ebcd46826961018ea038809bca86f14f6704c))
* **deps:** update vulnerable nanoid to 3.3.18 ([#402](https://github.com/oaslananka/boardreadyops/issues/402)) ([48be1f9](https://github.com/oaslananka/boardreadyops/commit/48be1f91346c622f7fcac32e16c7ea27f6d4fdfe))

## [1.30.3](https://github.com/oaslananka/boardreadyops/compare/v1.30.2...v1.30.3) (2026-08-09)


### Bug Fixes

* **cli:** add metadata-only runner artifact mode ([#352](https://github.com/oaslananka/boardreadyops/issues/352)) ([5a7fba3](https://github.com/oaslananka/boardreadyops/commit/5a7fba3eec2d5ef493db30d95a7808901ad832f3))
* **cli:** cancel in-flight runner analysis on shutdown ([#351](https://github.com/oaslananka/boardreadyops/issues/351)) ([6fb5ee9](https://github.com/oaslananka/boardreadyops/commit/6fb5ee94fca88298521452737f371b67f6274584)), refs [#41](https://github.com/oaslananka/boardreadyops/issues/41)
* **core:** clean crash-orphaned runner workspaces ([#353](https://github.com/oaslananka/boardreadyops/issues/353)) ([39af849](https://github.com/oaslananka/boardreadyops/commit/39af84911de1ecae24638021ecd6fc3c0d3bd9bd))
* **deps:** pin patched nanoid transitive ([#350](https://github.com/oaslananka/boardreadyops/issues/350)) ([37cb00c](https://github.com/oaslananka/boardreadyops/commit/37cb00c56c7c0094aafef10be53b022992a4cb68))
* **release:** harden npm trusted publishing ([#348](https://github.com/oaslananka/boardreadyops/issues/348)) ([fffa1cd](https://github.com/oaslananka/boardreadyops/commit/fffa1cdd938791d2888508f3ce88a433b13dd271)), refs [#334](https://github.com/oaslananka/boardreadyops/issues/334)
* **release:** pin npm publish to main workflow identity ([#354](https://github.com/oaslananka/boardreadyops/issues/354)) ([78aeeb4](https://github.com/oaslananka/boardreadyops/commit/78aeeb4d9c21f8f202fff6ff3908fd36c1ad844e)), refs [#334](https://github.com/oaslananka/boardreadyops/issues/334)

## [1.30.2](https://github.com/oaslananka/boardreadyops/compare/v1.30.1...v1.30.2) (2026-08-08)


### Bug Fixes

* **ci:** harden toolchain bootstrap isolation ([#342](https://github.com/oaslananka/boardreadyops/issues/342)) ([204ebf5](https://github.com/oaslananka/boardreadyops/commit/204ebf5fde6325ef359eba51613e50f0ad5f5e34))
* **ci:** restore dependency vulnerability gates ([#336](https://github.com/oaslananka/boardreadyops/issues/336)) ([257f16e](https://github.com/oaslananka/boardreadyops/commit/257f16e6df6487467ca33ad7660b61e7197d3455))
* **ci:** use Git-compatible null config paths ([#340](https://github.com/oaslananka/boardreadyops/issues/340)) ([2944474](https://github.com/oaslananka/boardreadyops/commit/29444745dc300fec63a310497cc5398859484d45))

## [1.30.1](https://github.com/oaslananka/boardreadyops/compare/v1.30.0...v1.30.1) (2026-08-05)


### Bug Fixes

* **core:** preserve directory symlinks in portable copies ([#328](https://github.com/oaslananka/boardreadyops/issues/328)) ([157b4a5](https://github.com/oaslananka/boardreadyops/commit/157b4a5015e9e5f89ec5863557f52f9532fb80c2))
* **quality:** resolve SonarQube code smells and refactor cognitive complexity ([#320](https://github.com/oaslananka/boardreadyops/issues/320)) ([48eaf5c](https://github.com/oaslananka/boardreadyops/commit/48eaf5cb049fd18dffbdac3b5769173fa6e19458))

## [1.30.0](https://github.com/oaslananka/boardreadyops/compare/v1.29.0...v1.30.0) (2026-08-03)


### Features

* **ci:** validate full worker fleet recovery ([#318](https://github.com/oaslananka/boardreadyops/issues/318)) ([3818d8f](https://github.com/oaslananka/boardreadyops/commit/3818d8f969fdbfe567da4e04f0939c31a2f9239b)), refs [#222](https://github.com/oaslananka/boardreadyops/issues/222)

## [1.29.0](https://github.com/oaslananka/boardreadyops/compare/v1.28.0...v1.29.0) (2026-08-02)


### Features

* **core:** permanently revoke runner registrations ([#316](https://github.com/oaslananka/boardreadyops/issues/316)) ([7a21f27](https://github.com/oaslananka/boardreadyops/commit/7a21f27d515b60efcd6ec3e2f4ca793ea1b254a6)), refs [#41](https://github.com/oaslananka/boardreadyops/issues/41)

## [1.28.0](https://github.com/oaslananka/boardreadyops/compare/v1.27.1...v1.28.0) (2026-08-02)


### Features

* **cloud:** expose aggregate runner fleet health ([#314](https://github.com/oaslananka/boardreadyops/issues/314)) ([71e0f3b](https://github.com/oaslananka/boardreadyops/commit/71e0f3b9ae1ac7c9cc9e18e5b4b2f1e22a107b20)), refs [#41](https://github.com/oaslananka/boardreadyops/issues/41)

## [1.27.1](https://github.com/oaslananka/boardreadyops/compare/v1.27.0...v1.27.1) (2026-08-02)


### Bug Fixes

* **release:** make binary uploads resumable ([#311](https://github.com/oaslananka/boardreadyops/issues/311)) ([e026df9](https://github.com/oaslananka/boardreadyops/commit/e026df9107e1f9c8565a26ae98110b140f33f37b)), closes [#310](https://github.com/oaslananka/boardreadyops/issues/310)
* **release:** repair assets for older tags ([#313](https://github.com/oaslananka/boardreadyops/issues/313)) ([df3186b](https://github.com/oaslananka/boardreadyops/commit/df3186bd6c45440086a4470b724057688792d4a3)), closes [#310](https://github.com/oaslananka/boardreadyops/issues/310)

## [1.27.0](https://github.com/oaslananka/boardreadyops/compare/v1.26.1...v1.27.0) (2026-08-02)


### Features

* **runner:** enforce signed minimum versions ([#308](https://github.com/oaslananka/boardreadyops/issues/308)) ([f70c10a](https://github.com/oaslananka/boardreadyops/commit/f70c10a3c62f89712eee9303d7d20f54ffe8786b)), refs [#41](https://github.com/oaslananka/boardreadyops/issues/41)

## [1.26.1](https://github.com/oaslananka/boardreadyops/compare/v1.26.0...v1.26.1) (2026-08-02)


### Bug Fixes

* **cloud:** bind target callbacks to exact revision ([#306](https://github.com/oaslananka/boardreadyops/issues/306)) ([8f8c476](https://github.com/oaslananka/boardreadyops/commit/8f8c4764ce561bb26da2ffae063d50ba00bc246c)), refs [#154](https://github.com/oaslananka/boardreadyops/issues/154)

## [1.26.0](https://github.com/oaslananka/boardreadyops/compare/v1.25.1...v1.26.0) (2026-08-02)


### Features

* **cloud:** add bounded soak recovery validation ([#300](https://github.com/oaslananka/boardreadyops/issues/300)) ([dab4b6e](https://github.com/oaslananka/boardreadyops/commit/dab4b6e3199cb361be5bc93f8d3bbbb388128427)), refs [#222](https://github.com/oaslananka/boardreadyops/issues/222)

## [1.25.1](https://github.com/oaslananka/boardreadyops/compare/v1.25.0...v1.25.1) (2026-08-01)


### Bug Fixes

* **ci:** keep release pull request history verified ([#298](https://github.com/oaslananka/boardreadyops/issues/298)) ([a00cde0](https://github.com/oaslananka/boardreadyops/commit/a00cde09085e5101cd2298a54e5bfa5f84c1b982))
* **ci:** satisfy release rewrite reliability checks ([#299](https://github.com/oaslananka/boardreadyops/issues/299)) ([4b89274](https://github.com/oaslananka/boardreadyops/commit/4b8927488fcffa27ea68063242186a420848b8ca))
* **core:** retain bounded control-plane history ([#295](https://github.com/oaslananka/boardreadyops/issues/295)) ([7218206](https://github.com/oaslananka/boardreadyops/commit/72182064909328b373beb745bec3b6feb327cfaa))

## [1.25.0](https://github.com/oaslananka/boardreadyops/compare/v1.24.1...v1.25.0) (2026-08-01)


### Features

* **core:** validate representative control-plane load ([#293](https://github.com/oaslananka/boardreadyops/issues/293)) ([75c38ea](https://github.com/oaslananka/boardreadyops/commit/75c38ea1546c2219af6c0f47dac5bd99450e41ed))
* **core:** verify PostgreSQL backup restores ([#290](https://github.com/oaslananka/boardreadyops/issues/290)) ([ea38a8b](https://github.com/oaslananka/boardreadyops/commit/ea38a8b9a8e60fdf1064b0c4ae96a499b8164a96))


### Bug Fixes

* **ci:** pin readiness workflow to v1.24.1 ([#288](https://github.com/oaslananka/boardreadyops/issues/288)) ([1d8bd78](https://github.com/oaslananka/boardreadyops/commit/1d8bd78d5dafbbe03587b9114d5ce68f0d961378))
* **core:** make backup verification CLI runnable ([#291](https://github.com/oaslananka/boardreadyops/issues/291)) ([01c42c3](https://github.com/oaslananka/boardreadyops/commit/01c42c389078b996a17a30a3688e5538b457291e))

## [1.24.1](https://github.com/oaslananka/boardreadyops/compare/v1.24.0...v1.24.1) (2026-08-01)


### Bug Fixes

* **core:** force safe-mode workspace cleanup ([#284](https://github.com/oaslananka/boardreadyops/issues/284)) ([a4e7a0f](https://github.com/oaslananka/boardreadyops/commit/a4e7a0fbec26fa65f845752bbf3f654a707758e2))
* **core:** purge terminal ephemeral records ([#282](https://github.com/oaslananka/boardreadyops/issues/282)) ([27b1de4](https://github.com/oaslananka/boardreadyops/commit/27b1de465d08b5ac99b5820ef74e1059f9a4e566))
* **core:** restrict safe-mode runtime extensions ([#286](https://github.com/oaslananka/boardreadyops/issues/286)) ([5d49715](https://github.com/oaslananka/boardreadyops/commit/5d4971591bf14db43ac04f0b84f01c6bbc61139b)), refs [#42](https://github.com/oaslananka/boardreadyops/issues/42)
* **core:** surface trust restrictions in GitHub ([#285](https://github.com/oaslananka/boardreadyops/issues/285)) ([8eb870d](https://github.com/oaslananka/boardreadyops/commit/8eb870d675663e70a40cf87970253908e7871ea7)), refs [#42](https://github.com/oaslananka/boardreadyops/issues/42)
* **web:** bind dashboard reads to tenant scope ([#287](https://github.com/oaslananka/boardreadyops/issues/287)) ([6812cef](https://github.com/oaslananka/boardreadyops/commit/6812cefdf22a941fcda48923e1d9e804903a7538))

## [1.24.0](https://github.com/oaslananka/boardreadyops/compare/v1.23.0...v1.24.0) (2026-07-31)


### Features

* **core:** add reconnectable run refresh ([#273](https://github.com/oaslananka/boardreadyops/issues/273)) ([d3c1a01](https://github.com/oaslananka/boardreadyops/commit/d3c1a01263fd2be89968ee07bc217bfd158e04ad))
* **core:** handle GitHub App setup handoff ([#274](https://github.com/oaslananka/boardreadyops/issues/274)) ([e8d01b1](https://github.com/oaslananka/boardreadyops/commit/e8d01b1d2b60bcae144cef871e030109b1b28608)), closes [#16](https://github.com/oaslananka/boardreadyops/issues/16)
* **core:** persist release-run trust mode ([#272](https://github.com/oaslananka/boardreadyops/issues/272)) ([00a5c1b](https://github.com/oaslananka/boardreadyops/commit/00a5c1b992c8ae346aa9698a0fa25f22edc4e8b3))


### Bug Fixes

* **core:** bind callbacks to trust snapshots ([#281](https://github.com/oaslananka/boardreadyops/issues/281)) ([485ff4e](https://github.com/oaslananka/boardreadyops/commit/485ff4eb9bc8051d380802349a95cdde50500c19))
* **core:** bind runner leases to trust snapshots ([#278](https://github.com/oaslananka/boardreadyops/issues/278)) ([a9691f0](https://github.com/oaslananka/boardreadyops/commit/a9691f0f8390887b6f8b4af11a20a4aa7150bd1a)), refs [#42](https://github.com/oaslananka/boardreadyops/issues/42)
* **core:** expire stale control-plane credentials ([#280](https://github.com/oaslananka/boardreadyops/issues/280)) ([96013db](https://github.com/oaslananka/boardreadyops/commit/96013db3849011dc2a0eb258a535400691b1b590))
* **core:** fail private dashboards closed ([#276](https://github.com/oaslananka/boardreadyops/issues/276)) ([cb9cfdc](https://github.com/oaslananka/boardreadyops/commit/cb9cfdce405d012715055fa16df26b6165f1db6e))
* **core:** purge expired runner request nonces ([#277](https://github.com/oaslananka/boardreadyops/issues/277)) ([2d8ce0f](https://github.com/oaslananka/boardreadyops/commit/2d8ce0f52ea8befd9427f9c8ae5bad6e491a54e6)), refs [#44](https://github.com/oaslananka/boardreadyops/issues/44)
* **core:** suppress safe-mode artifact uploads ([#279](https://github.com/oaslananka/boardreadyops/issues/279)) ([aa0a83d](https://github.com/oaslananka/boardreadyops/commit/aa0a83dad17e13179f72cf170a1f4e1ad9e8cc92)), refs [#42](https://github.com/oaslananka/boardreadyops/issues/42)

## [1.23.0](https://github.com/oaslananka/boardreadyops/compare/v1.22.0...v1.23.0) (2026-07-30)


### Features

* **cloud:** add repository setup and readiness flow ([#269](https://github.com/oaslananka/boardreadyops/issues/269)) ([66f6f45](https://github.com/oaslananka/boardreadyops/commit/66f6f45631a3084d4c02ea38ab40b99f9a046d04))
* scale run investigation dashboard ([#266](https://github.com/oaslananka/boardreadyops/issues/266)) ([cf8327a](https://github.com/oaslananka/boardreadyops/commit/cf8327a216bac5536572af06eb74c9f133193842)), closes [#221](https://github.com/oaslananka/boardreadyops/issues/221)

## [1.22.0](https://github.com/oaslananka/boardreadyops/compare/v1.21.0...v1.22.0) (2026-07-29)


### Features

* **core:** delete replaced artifact objects ([#263](https://github.com/oaslananka/boardreadyops/issues/263)) ([b735b08](https://github.com/oaslananka/boardreadyops/commit/b735b082a76a7845701e3ca5575479f26ff94b29)), refs [#44](https://github.com/oaslananka/boardreadyops/issues/44)

## [1.21.0](https://github.com/oaslananka/boardreadyops/compare/v1.20.0...v1.21.0) (2026-07-29)


### Features

* **core:** configure artifact capability expiry ([#261](https://github.com/oaslananka/boardreadyops/issues/261)) ([d40b366](https://github.com/oaslananka/boardreadyops/commit/d40b366501fa3fa36ff2655be626929f6a8a5410)), relates to [#44](https://github.com/oaslananka/boardreadyops/issues/44)
* **core:** configure webhook retention ([#259](https://github.com/oaslananka/boardreadyops/issues/259)) ([62db74f](https://github.com/oaslananka/boardreadyops/commit/62db74f378c17f5d7ae5de63d55d612a54570b72)), relates to [#44](https://github.com/oaslananka/boardreadyops/issues/44)

## [1.20.0](https://github.com/oaslananka/boardreadyops/compare/v1.19.0...v1.20.0) (2026-07-29)


### Features

* **core:** add tenant-scoped audit export ([#252](https://github.com/oaslananka/boardreadyops/issues/252)) ([dd5868e](https://github.com/oaslananka/boardreadyops/commit/dd5868eb59d4ba156a04794ae72907e71abf119b))
* **core:** audit artifact download starts ([#254](https://github.com/oaslananka/boardreadyops/issues/254)) ([32454f9](https://github.com/oaslananka/boardreadyops/commit/32454f98b7a4bde9b9ae1965494c3e13339ff757))
* **core:** audit GitHub App lifecycle changes ([#255](https://github.com/oaslananka/boardreadyops/issues/255)) ([ba36ebd](https://github.com/oaslananka/boardreadyops/commit/ba36ebd8ea959b4b66684e8bc1d9f2e67f861db7))
* **core:** audit installation suspension lifecycle ([#256](https://github.com/oaslananka/boardreadyops/issues/256)) ([588ed06](https://github.com/oaslananka/boardreadyops/commit/588ed068586b3a97782c0d1ae12f079ffc710657))
* **core:** audit replaced artifact records ([#258](https://github.com/oaslananka/boardreadyops/issues/258)) ([7c111e1](https://github.com/oaslananka/boardreadyops/commit/7c111e11a39b9a422636b91dc6ef3b5d416ec274))
* **core:** expose release decision audit summary ([#257](https://github.com/oaslananka/boardreadyops/issues/257)) ([7cf8ed8](https://github.com/oaslananka/boardreadyops/commit/7cf8ed874279f722f40d49ba865b35ef09a7ded2))

## [1.19.0](https://github.com/oaslananka/boardreadyops/compare/v1.18.0...v1.19.0) (2026-07-27)


### Features

* **ci:** add cloud coverage and monorepo verification ([#230](https://github.com/oaslananka/boardreadyops/issues/230)) ([78e1ab5](https://github.com/oaslananka/boardreadyops/commit/78e1ab530bc8d59b38c14bfb175c7191d9f48ef9))
* **ci:** add reproducible repository toolchain ([#228](https://github.com/oaslananka/boardreadyops/issues/228)) ([71a694f](https://github.com/oaslananka/boardreadyops/commit/71a694f92ee82454ec18b49e467353288778a738)), closes [#220](https://github.com/oaslananka/boardreadyops/issues/220)
* **ci:** add synthetic target-repository canaries ([#238](https://github.com/oaslananka/boardreadyops/issues/238)) ([8e73aee](https://github.com/oaslananka/boardreadyops/commit/8e73aeef9c939478f0181c2517eec511d4da42d5))
* **cloud:** emit control-plane SLI snapshots ([#214](https://github.com/oaslananka/boardreadyops/issues/214)) ([a61e88a](https://github.com/oaslananka/boardreadyops/commit/a61e88a70bc4d0bc693006f9512b79c8d5d23b3c))
* **core:** add control-plane SLO alerting ([#235](https://github.com/oaslananka/boardreadyops/issues/235)) ([7eb6bb7](https://github.com/oaslananka/boardreadyops/commit/7eb6bb7246e654cc678968cdf8322290a297263a))
* **core:** add tenant-scoped dead-letter operator API ([#233](https://github.com/oaslananka/boardreadyops/issues/233)) ([d696f20](https://github.com/oaslananka/boardreadyops/commit/d696f207185043340b97a0313136d2fc28856d8b))
* **core:** add versioned release-run transitions ([#242](https://github.com/oaslananka/boardreadyops/issues/242)) ([9b4e6aa](https://github.com/oaslananka/boardreadyops/commit/9b4e6aa9db51f5bce25a0d7f79a3aae32750adcb))
* **core:** guard Check Run creation transitions ([#245](https://github.com/oaslananka/boardreadyops/issues/245)) ([4dba216](https://github.com/oaslananka/boardreadyops/commit/4dba2164b6601ce9d35bcf9e39f46b0a4641fc12))
* **core:** guard release-run supersession ([#247](https://github.com/oaslananka/boardreadyops/issues/247)) ([2266b4c](https://github.com/oaslananka/boardreadyops/commit/2266b4c0891d65508545d6c56398dca0662e6cc9))
* **core:** guard runner lease transitions ([#249](https://github.com/oaslananka/boardreadyops/issues/249)) ([1aae59b](https://github.com/oaslananka/boardreadyops/commit/1aae59be77b7b0860f322ae28fe1bb6e0be12d9a))
* **core:** guard runner result transitions ([#248](https://github.com/oaslananka/boardreadyops/issues/248)) ([3ebca30](https://github.com/oaslananka/boardreadyops/commit/3ebca30d0bcee64716d1588e052d7b71a261aa13))
* **core:** guard workflow dispatch transitions ([#244](https://github.com/oaslananka/boardreadyops/issues/244)) ([710fbbb](https://github.com/oaslananka/boardreadyops/commit/710fbbb4ca33d20b1a6754ffc02044abe3c73613))
* **core:** guard workflow reconciliation transitions ([#246](https://github.com/oaslananka/boardreadyops/issues/246)) ([9749ce6](https://github.com/oaslananka/boardreadyops/commit/9749ce6e4a9b8c53436ea8cef79adaf545f044a5))
* **core:** reconcile GitHub Check Run drift ([#236](https://github.com/oaslananka/boardreadyops/issues/236)) ([2d07e25](https://github.com/oaslananka/boardreadyops/commit/2d07e251bfb311454b905a961de5d2c949ab435e))
* **core:** reconcile missed GitHub workflow callbacks ([#234](https://github.com/oaslananka/boardreadyops/issues/234)) ([1f8253d](https://github.com/oaslananka/boardreadyops/commit/1f8253df545d736f50e297ee91d8d64162527227))
* **core:** reconcile webhook inbox and lifecycle job drift ([#237](https://github.com/oaslananka/boardreadyops/issues/237)) ([284b483](https://github.com/oaslananka/boardreadyops/commit/284b483ba9186f46f421e056ee16ea2a7ba1b097))


### Bug Fixes

* **ci:** harden supply-chain and container policies ([#231](https://github.com/oaslananka/boardreadyops/issues/231)) ([a7b5ed0](https://github.com/oaslananka/boardreadyops/commit/a7b5ed0e359f89f393e35ad1d0ca1f436b599e84))
* **ci:** make NOTICE verification immutable ([#223](https://github.com/oaslananka/boardreadyops/issues/223)) ([9262984](https://github.com/oaslananka/boardreadyops/commit/9262984cc9bab8d7c1fd303fd26a31b186f06c4e))
* **ci:** persist solo-maintainer review policy ([#232](https://github.com/oaslananka/boardreadyops/issues/232)) ([1e7adcf](https://github.com/oaslananka/boardreadyops/commit/1e7adcf6109a0a60713ad94a0eb44f2534581597))
* **deps:** patch OSV dependency findings ([#240](https://github.com/oaslananka/boardreadyops/issues/240)) ([4078861](https://github.com/oaslananka/boardreadyops/commit/40788612c2a84d185f7d3f087c0d2a525295ad87))
* **deps:** update dependency next to v16.2.11 [security] ([#229](https://github.com/oaslananka/boardreadyops/issues/229)) ([63d0771](https://github.com/oaslananka/boardreadyops/commit/63d0771423e3ac93c312672b22a7052c87a139ec))
* **governance:** require reviewed main pull requests ([#224](https://github.com/oaslananka/boardreadyops/issues/224)) ([4cae73f](https://github.com/oaslananka/boardreadyops/commit/4cae73ff2aeef6d139aa6df8e2aaf5d2f4bdead8))
* **governance:** restore signed commit enforcement ([#225](https://github.com/oaslananka/boardreadyops/issues/225)) ([7a44e1f](https://github.com/oaslananka/boardreadyops/commit/7a44e1f988dc808d92492836282a2aceeb173ed2))
* **security:** add aggregate merge gate ([#226](https://github.com/oaslananka/boardreadyops/issues/226)) ([02038db](https://github.com/oaslananka/boardreadyops/commit/02038dbcac3d5f10595c2365595c04fd50ec783b))

## [1.18.0](https://github.com/oaslananka/boardreadyops/compare/v1.17.0...v1.18.0) (2026-07-22)


### Features

* **db:** add reconciliation operations foundation ([#212](https://github.com/oaslananka/boardreadyops/issues/212)) ([d419695](https://github.com/oaslananka/boardreadyops/commit/d41969572bec0a987eb5c7379cb3504ed0cf5f51))

## [1.17.0](https://github.com/oaslananka/boardreadyops/compare/v1.16.0...v1.17.0) (2026-07-22)


### Features

* **cloud:** harden crash-recoverable worker runtime ([#210](https://github.com/oaslananka/boardreadyops/issues/210)) ([a7a2f41](https://github.com/oaslananka/boardreadyops/commit/a7a2f41aac3da50b0e8c886601607b420fe5e96b)), closes [#189](https://github.com/oaslananka/boardreadyops/issues/189)

## [1.16.0](https://github.com/oaslananka/boardreadyops/compare/v1.15.0...v1.16.0) (2026-07-22)


### Features

* **cloud:** dispatch transactional outbox effects ([#208](https://github.com/oaslananka/boardreadyops/issues/208)) ([3146836](https://github.com/oaslananka/boardreadyops/commit/3146836e3c28aa180a8d9308c94c02f69027cccd)), closes [#188](https://github.com/oaslananka/boardreadyops/issues/188)
* **db:** add atomic release-run outbox producer ([#207](https://github.com/oaslananka/boardreadyops/issues/207)) ([e8721d1](https://github.com/oaslananka/boardreadyops/commit/e8721d10152f544fe86fae3307dce69af47917dd))
* **db:** add transactional outbox foundation ([#205](https://github.com/oaslananka/boardreadyops/issues/205)) ([e919758](https://github.com/oaslananka/boardreadyops/commit/e91975870c5534c90303fb90a3621bd0b3842070))


### Bug Fixes

* **deps:** patch Hono adapter and sharp advisories ([#209](https://github.com/oaslananka/boardreadyops/issues/209)) ([9ca259c](https://github.com/oaslananka/boardreadyops/commit/9ca259c295cad4a158dd006f5e43838b4e4980a3))

## [1.15.0](https://github.com/oaslananka/boardreadyops/compare/v1.14.0...v1.15.0) (2026-07-22)


### Features

* **security:** adopt tokenless OSV dependency scanning ([#203](https://github.com/oaslananka/boardreadyops/issues/203)) ([8429fe3](https://github.com/oaslananka/boardreadyops/commit/8429fe33006031be6cd8a7fdec2d0f6c041ba255))

## [1.14.0](https://github.com/oaslananka/boardreadyops/compare/v1.13.0...v1.14.0) (2026-07-21)


### Features

* **ci:** add dependency and security automation ([#193](https://github.com/oaslananka/boardreadyops/issues/193)) ([63e259e](https://github.com/oaslananka/boardreadyops/commit/63e259e9da820f859575ec3f56eadb44c9c9e356))
* **ci:** expand Codecov observability ([#201](https://github.com/oaslananka/boardreadyops/issues/201)) ([ae27422](https://github.com/oaslananka/boardreadyops/commit/ae27422d6e551e3464630524a25146e92c325589))
* **ci:** provision admin database URL ([#183](https://github.com/oaslananka/boardreadyops/issues/183)) ([b5c9ab3](https://github.com/oaslananka/boardreadyops/commit/b5c9ab39a3be495c389fa2baad6cc9e92419b5ff))
* **ci:** run readiness in target repositories ([843d0ca](https://github.com/oaslananka/boardreadyops/commit/843d0ca63a1e318e5119e7d573197a931782363a))
* **ci:** standardize workflow security linting ([#202](https://github.com/oaslananka/boardreadyops/issues/202)) ([a073226](https://github.com/oaslananka/boardreadyops/commit/a073226d796c1da0c270310e100538068972b8bb))
* **core:** durably accept GitHub webhooks ([#198](https://github.com/oaslananka/boardreadyops/issues/198)) ([cd1f6a9](https://github.com/oaslananka/boardreadyops/commit/cd1f6a980d242fb6215e49ec434f8dad92562f4b))
* **core:** establish VPS-independent cloud runtime foundation ([#192](https://github.com/oaslananka/boardreadyops/issues/192)) ([ac58985](https://github.com/oaslananka/boardreadyops/commit/ac58985941e8d8d56bab0f51d296d7ea20f63038))
* **report:** improve PR readiness output ([#200](https://github.com/oaslananka/boardreadyops/issues/200)) ([6909e6b](https://github.com/oaslananka/boardreadyops/commit/6909e6bf7c66b2196c11e6b19bc7f9011ee80043))


### Bug Fixes

* **ci:** enable repository config scoping ([27e40cf](https://github.com/oaslananka/boardreadyops/commit/27e40cfc02e5d25f6d52a85d022ee531177fab33))
* **ci:** enable repository project scoping ([6c1fc5c](https://github.com/oaslananka/boardreadyops/commit/6c1fc5c5a81ca9e0a63375b643f4a72f7aabf705))
* **ci:** pin resolvable Renovate action ([#195](https://github.com/oaslananka/boardreadyops/issues/195)) ([b75e4c1](https://github.com/oaslananka/boardreadyops/commit/b75e4c12f0de0c5c81e0c6da24e5a6be553faa13))
* **ci:** support rollout policy files ([#186](https://github.com/oaslananka/boardreadyops/issues/186)) ([6c2a7b2](https://github.com/oaslananka/boardreadyops/commit/6c2a7b2377d2eab8a809f5315b9e535d5a5c3898))

## [1.13.0](https://github.com/oaslananka/boardreadyops/compare/v1.12.1...v1.13.0) (2026-07-14)


### Features

* **cli:** add customer self-hosted runner loop ([#180](https://github.com/oaslananka/boardreadyops/issues/180)) ([68307be](https://github.com/oaslananka/boardreadyops/commit/68307be80c174247302c61df4fd386bd0335ccdc))


### Bug Fixes

* **ci:** verify standalone web runtime ([#181](https://github.com/oaslananka/boardreadyops/issues/181)) ([6a273f0](https://github.com/oaslananka/boardreadyops/commit/6a273f062a16fa6ddada898bed34381172e12c55))

## [1.12.1](https://github.com/oaslananka/boardreadyops/compare/v1.12.0...v1.12.1) (2026-07-13)


### Bug Fixes

* **ci:** restore clean web Docker builds ([#179](https://github.com/oaslananka/boardreadyops/issues/179)) ([0bfb14e](https://github.com/oaslananka/boardreadyops/commit/0bfb14e62d72976eb780395de1081f1f96b2cb47))
* **ci:** restore Sonar main quality gate ([#177](https://github.com/oaslananka/boardreadyops/issues/177)) ([31299d0](https://github.com/oaslananka/boardreadyops/commit/31299d070d4260d33762f66bca50337d66ba948e))

## [1.12.0](https://github.com/oaslananka/boardreadyops/compare/v1.11.0...v1.12.0) (2026-07-13)


### Features

* **runner:** add execution routing policy ([#171](https://github.com/oaslananka/boardreadyops/issues/171)) ([3bcea5f](https://github.com/oaslananka/boardreadyops/commit/3bcea5fab7ead4703180f389341d36a63c04cb16))

## [1.11.0](https://github.com/oaslananka/boardreadyops/compare/v1.10.0...v1.11.0) (2026-07-13)


### Features

* **runner:** add artifact capability and upload routes ([#160](https://github.com/oaslananka/boardreadyops/issues/160)) ([3ea6e42](https://github.com/oaslananka/boardreadyops/commit/3ea6e42e1dd9aac28cfd214db6a2a2dbd25d6b42))
* **runner:** add artifact upload capability store ([#159](https://github.com/oaslananka/boardreadyops/issues/159)) ([921c4b0](https://github.com/oaslananka/boardreadyops/commit/921c4b088279c87efb9c9b8c0a1d84679103b54e))
* **runner:** add self-hosted activation endpoint ([#164](https://github.com/oaslananka/boardreadyops/issues/164)) ([72c1e8c](https://github.com/oaslananka/boardreadyops/commit/72c1e8ca7f7a44af47ec8bbfa6b04c0e16ad7fc8))
* **runner:** add self-hosted enrollment store ([#163](https://github.com/oaslananka/boardreadyops/issues/163)) ([7cfaadf](https://github.com/oaslananka/boardreadyops/commit/7cfaadf1b9c82ec6cbcc490e97de2e24e2e2cc37))
* **runner:** add signed claim and lease routes ([#158](https://github.com/oaslananka/boardreadyops/issues/158)) ([3c99ecf](https://github.com/oaslananka/boardreadyops/commit/3c99ecf82365034c6a8d31f0d1bdde7013872714))
* **runner:** add signed lease protocol foundation ([#155](https://github.com/oaslananka/boardreadyops/issues/155)) ([5ecae92](https://github.com/oaslananka/boardreadyops/commit/5ecae92472d806dd1328a80d75c205aa01c2e2a9))
* **runner:** add signed terminal result route ([#162](https://github.com/oaslananka/boardreadyops/issues/162)) ([c26a459](https://github.com/oaslananka/boardreadyops/commit/c26a459230afeb262af64aaf81b440044d845640))
* **runner:** add transactional lease store ([#157](https://github.com/oaslananka/boardreadyops/issues/157)) ([e520dda](https://github.com/oaslananka/boardreadyops/commit/e520dda52807f97dc5a301d6624d34bcb4af1e24))
* **runner:** authorize signed terminal results ([#161](https://github.com/oaslananka/boardreadyops/issues/161)) ([94b0e5f](https://github.com/oaslananka/boardreadyops/commit/94b0e5fa2365db14c996331ca9da81567682f98f))

## [1.10.0](https://github.com/oaslananka/boardreadyops/compare/v1.9.0...v1.10.0) (2026-07-12)


### Features

* **core:** track release run attempts ([#146](https://github.com/oaslananka/boardreadyops/issues/146)) ([83d5d21](https://github.com/oaslananka/boardreadyops/commit/83d5d216f9706e77a9e8a78bc5195e59c52df6e6))


### Bug Fixes

* **core:** tolerate unavailable readiness comments ([#148](https://github.com/oaslananka/boardreadyops/issues/148)) ([f3cc4ec](https://github.com/oaslananka/boardreadyops/commit/f3cc4ec32eaa18618af0565199740852ab6c6d43))

## [1.9.0](https://github.com/oaslananka/boardreadyops/compare/v1.8.4...v1.9.0) (2026-07-12)


### Features

* **core:** persist versioned runner results ([#144](https://github.com/oaslananka/boardreadyops/issues/144)) ([8f8b6b9](https://github.com/oaslananka/boardreadyops/commit/8f8b6b94f377a510bf836e7d547bb73c61f9139b))

## [1.8.4](https://github.com/oaslananka/boardreadyops/compare/v1.8.3...v1.8.4) (2026-07-11)


### Bug Fixes

* **release:** use publisher token for GHCR ([#142](https://github.com/oaslananka/boardreadyops/issues/142)) ([7efd10c](https://github.com/oaslananka/boardreadyops/commit/7efd10c54482af5c5c7bab631704f04500c64bfa))

## [1.8.3](https://github.com/oaslananka/boardreadyops/compare/v1.8.2...v1.8.3) (2026-07-11)


### Bug Fixes

* **core:** bind runner results to execution attempts ([#140](https://github.com/oaslananka/boardreadyops/issues/140)) ([4074403](https://github.com/oaslananka/boardreadyops/commit/407440369edcab46fb1ec5160217bfd23bbd83f7))

## [1.8.2](https://github.com/oaslananka/boardreadyops/compare/v1.8.1...v1.8.2) (2026-07-11)


### Bug Fixes

* **core:** persist runner results atomically ([#137](https://github.com/oaslananka/boardreadyops/issues/137)) ([f3b83df](https://github.com/oaslananka/boardreadyops/commit/f3b83dfa0c6f7befd282e2c7622ff5b560d06791))
* **core:** reject superseded runner results ([#139](https://github.com/oaslananka/boardreadyops/issues/139)) ([7d67ea3](https://github.com/oaslananka/boardreadyops/commit/7d67ea378b01801e728a52593e8c058240fb9848))

## [1.8.1](https://github.com/oaslananka/boardreadyops/compare/v1.8.0...v1.8.1) (2026-07-11)


### Bug Fixes

* **ci:** accept npm 12 pack metadata ([#134](https://github.com/oaslananka/boardreadyops/issues/134)) ([552596d](https://github.com/oaslananka/boardreadyops/commit/552596d3b76fa21a63cd0bf1841498dc23881921))
* **ci:** parse npm 12 package maps ([#135](https://github.com/oaslananka/boardreadyops/issues/135)) ([ab72c61](https://github.com/oaslananka/boardreadyops/commit/ab72c61c8d2cf99f4b77ebc4919a58173a2d04c9))
* **ci:** verify npm tarballs directly ([#132](https://github.com/oaslananka/boardreadyops/issues/132)) ([741df47](https://github.com/oaslananka/boardreadyops/commit/741df47e9f6a5f6f1fa2c0e954f61c3300055cfc))

## [1.8.0](https://github.com/oaslananka/boardreadyops/compare/v1.7.2...v1.8.0) (2026-07-11)


### Features

* **adapters:** add Zephyr, ESP-IDF, and STM32CubeMX firmware contract adapters ([#74](https://github.com/oaslananka/boardreadyops/issues/74)) ([1580cdc](https://github.com/oaslananka/boardreadyops/commit/1580cdc7556e606707db778582d19c915bbfc673)), closes [#40](https://github.com/oaslananka/boardreadyops/issues/40)
* add cloud database bootstrap migrations ([#68](https://github.com/oaslananka/boardreadyops/issues/68)) ([6596105](https://github.com/oaslananka/boardreadyops/commit/6596105fa758b66ce209aee6640bb0deaec7dffc))
* add GitHub App lifecycle persistence ports ([#65](https://github.com/oaslananka/boardreadyops/issues/65)) ([46c0228](https://github.com/oaslananka/boardreadyops/commit/46c022830c6e0103e37ff3d5b6f7f7b453ab95e4))
* add readiness runner workflow ([f0c5daf](https://github.com/oaslananka/boardreadyops/commit/f0c5daf0897f2a3db5eb2d1b76b9292de9834252))
* add readiness workflow lifecycle dispatch hooks ([70a1d8c](https://github.com/oaslananka/boardreadyops/commit/70a1d8c727bdfa53abcf3c4e9ae64a7cfa5007e6))
* add self-hosted cloud skeleton ([#61](https://github.com/oaslananka/boardreadyops/issues/61)) ([56a571d](https://github.com/oaslananka/boardreadyops/commit/56a571dab414cf1abbc327da0d2c69551d0cb5a0))
* **bom:** add approved alternates schema and suppress single-source risk for documented substitutes ([#75](https://github.com/oaslananka/boardreadyops/issues/75)) ([8ea5063](https://github.com/oaslananka/boardreadyops/commit/8ea5063b3dbc9b1a9860ec3272d96dd69deb3cbd)), closes [#36](https://github.com/oaslananka/boardreadyops/issues/36)
* **bom:** add bom.risk-score rule and BOM supply-chain risk summary ([#76](https://github.com/oaslananka/boardreadyops/issues/76)) ([7451205](https://github.com/oaslananka/boardreadyops/commit/7451205e88ec30918788e7ba4d438756e8c249b9)), closes [#37](https://github.com/oaslananka/boardreadyops/issues/37)
* **bom:** add component identity normalization and conflict detection ([#78](https://github.com/oaslananka/boardreadyops/issues/78)) ([2af8e5a](https://github.com/oaslananka/boardreadyops/commit/2af8e5a43047de845f34efec0490bdbe3531c02b))
* **bom:** lifecycle status abstraction and unknown-lifecycle rule (closes [#38](https://github.com/oaslananka/boardreadyops/issues/38)) ([10e58cb](https://github.com/oaslananka/boardreadyops/commit/10e58cb74762a82b9d518769148600949dc52134))
* **bom:** supplier intelligence plugin interface and static provider (closes [#39](https://github.com/oaslananka/boardreadyops/issues/39)) ([7451dec](https://github.com/oaslananka/boardreadyops/commit/7451dec4dc665954cadb47994536d5d4dc0baa65))
* **core:** render hosted release run details ([#113](https://github.com/oaslananka/boardreadyops/issues/113)) ([f5ca4a3](https://github.com/oaslananka/boardreadyops/commit/f5ca4a345e9da575dac3b53c642000df5fdce999))
* **core:** rule pack architecture with defineRulePack and 5 built-in presets (closes [#50](https://github.com/oaslananka/boardreadyops/issues/50), closes [#51](https://github.com/oaslananka/boardreadyops/issues/51)) ([5080332](https://github.com/oaslananka/boardreadyops/commit/508033220de195e1acff0591bcb990b2b1bd73ec))
* **core:** serve signed artifact downloads ([#115](https://github.com/oaslananka/boardreadyops/issues/115)) ([5bbf126](https://github.com/oaslananka/boardreadyops/commit/5bbf126b6d686c1597acac3fa5d5242599d4e419))
* create PR readiness check run lifecycle ([94944ed](https://github.com/oaslananka/boardreadyops/commit/94944ed77b367e6974cd589bd39d2366a9d264ab))
* **db:** add self-hosted runner registration foundation ([#118](https://github.com/oaslananka/boardreadyops/issues/118)) ([55c64c8](https://github.com/oaslananka/boardreadyops/commit/55c64c8a1263a8cbda2cc75eead6d641228d57ff))
* **db:** add tenant-scoped audit log foundation ([#119](https://github.com/oaslananka/boardreadyops/issues/119)) ([5b5abec](https://github.com/oaslananka/boardreadyops/commit/5b5abec5938e7e3b65b8548ad8a94657ffc6a5b4))
* **docs:** shareable public demo scenarios with pre-generated reports (closes [#49](https://github.com/oaslananka/boardreadyops/issues/49)) ([29db629](https://github.com/oaslananka/boardreadyops/commit/29db62946a3cd99613cb125664e7dc677443e5c1))
* **github-app:** add private repo and fork PR safe mode ([#117](https://github.com/oaslananka/boardreadyops/issues/117)) ([e967381](https://github.com/oaslananka/boardreadyops/commit/e967381198bcfaa2c4df8d6d669adf3772228a17))
* normalize GitHub App lifecycle events ([#64](https://github.com/oaslananka/boardreadyops/issues/64)) ([5c60432](https://github.com/oaslananka/boardreadyops/commit/5c6043252b46a951a5fe726e0eabd41128e17c40))
* persist GitHub webhook lifecycle actions ([#66](https://github.com/oaslananka/boardreadyops/issues/66)) ([ab060c1](https://github.com/oaslananka/boardreadyops/commit/ab060c1a6c5830fa6f196088fc5a2cc2bd001c17))
* persist GitHub webhook lifecycle actions ([#67](https://github.com/oaslananka/boardreadyops/issues/67)) ([2b88cc5](https://github.com/oaslananka/boardreadyops/commit/2b88cc5a91fa20fa8c6e66d7f57002ed72ad9aa7))
* **release:** add prototype/pilot/production release modes ([#77](https://github.com/oaslananka/boardreadyops/issues/77)) ([0e15675](https://github.com/oaslananka/boardreadyops/commit/0e1567514c6da2410db7183152ba84a780d002d0)), closes [#31](https://github.com/oaslananka/boardreadyops/issues/31)
* **release:** add release manifest schema, checksums.txt, and manifest coverage verification ([#81](https://github.com/oaslananka/boardreadyops/issues/81)) ([eb647b6](https://github.com/oaslananka/boardreadyops/commit/eb647b67b634ad8a6f5f2c60f2a7369d5e08a4d5))
* **release:** run diff comparison and release history trend analysis (closes [#27](https://github.com/oaslananka/boardreadyops/issues/27), closes [#29](https://github.com/oaslananka/boardreadyops/issues/29)) ([5da9e97](https://github.com/oaslananka/boardreadyops/commit/5da9e97a7cbc989afa3b00ea3a0814732bb01648))
* **report:** standardize report contracts with evidence schema, SARIF tags, and JUnit timestamp ([#79](https://github.com/oaslananka/boardreadyops/issues/79)) ([4717933](https://github.com/oaslananka/boardreadyops/commit/4717933d8e608719a460ce032a4bd7582339913d))
* **rules:** add manufacturing.package-completeness rule ([#80](https://github.com/oaslananka/boardreadyops/issues/80)) ([1b6d13a](https://github.com/oaslananka/boardreadyops/commit/1b6d13a030d6734a65e5290349cfdb00626c716b)), closes [#30](https://github.com/oaslananka/boardreadyops/issues/30)
* **runner:** add fail-closed runner mode configuration ([#120](https://github.com/oaslananka/boardreadyops/issues/120)) ([2bfd090](https://github.com/oaslananka/boardreadyops/commit/2bfd0904c756cc4b0c729e9e5d27a6510e65d088))
* **runner:** sign callbacks and publish product readiness output ([#116](https://github.com/oaslananka/boardreadyops/issues/116)) ([f812274](https://github.com/oaslananka/boardreadyops/commit/f81227478821739c2d97a658a800a630eec8445c))
* **vendors:** add generic preset profiles for prototype, assembly-ready, and production ([#82](https://github.com/oaslananka/boardreadyops/issues/82)) ([8b0c06c](https://github.com/oaslananka/boardreadyops/commit/8b0c06cec7344a76a426def840fc1f7252456dea)), closes [#32](https://github.com/oaslananka/boardreadyops/issues/32)
* wire web runner client into GitHub webhook lifecycle ([1589257](https://github.com/oaslananka/boardreadyops/commit/1589257d23d2e0217e2e636baee03a368e256994)), closes [#21](https://github.com/oaslananka/boardreadyops/issues/21)


### Bug Fixes

* add runtime JS check run client ([cb6dae6](https://github.com/oaslananka/boardreadyops/commit/cb6dae61ec1d74536203ca3c2ec924e160a30420))
* **ci:** make release preflight reproducible ([#131](https://github.com/oaslananka/boardreadyops/issues/131)) ([8e86187](https://github.com/oaslananka/boardreadyops/commit/8e86187842a6d5222965b14fabc6a1c7f33dabdd))
* **ci:** use release token for release pull requests ([#129](https://github.com/oaslananka/boardreadyops/issues/129)) ([160aa63](https://github.com/oaslananka/boardreadyops/commit/160aa63e1a85026d9fb5c83cd88ddfdaa657849e))
* copy scripts into web Docker deps stage ([#70](https://github.com/oaslananka/boardreadyops/issues/70)) ([cc86032](https://github.com/oaslananka/boardreadyops/commit/cc86032a0776eb1452fcf081f3b80649a57cabf0))
* **core:** authenticate runner callbacks with GitHub OIDC ([#128](https://github.com/oaslananka/boardreadyops/issues/128)) ([7a3b6cf](https://github.com/oaslananka/boardreadyops/commit/7a3b6cfd821c7bae7eb16ee25c8209b7e22a05a0))
* **core:** support file-backed runtime secrets ([#126](https://github.com/oaslananka/boardreadyops/issues/126)) ([9a6d679](https://github.com/oaslananka/boardreadyops/commit/9a6d679ddf7190968575923e13a018cc63b68b6c))
* **core:** tolerate unavailable readiness comments ([#127](https://github.com/oaslananka/boardreadyops/issues/127)) ([ed83e7b](https://github.com/oaslananka/boardreadyops/commit/ed83e7b9a146609abca0be6725cf39271bad26e1))
* **github-app:** make release rollout opt-in by config ([#109](https://github.com/oaslananka/boardreadyops/issues/109)) ([eeb9f6e](https://github.com/oaslananka/boardreadyops/commit/eeb9f6ed5819c96a6cee4ca6f618e00ae0391e4d))
* make cloud releases immutable ([#124](https://github.com/oaslananka/boardreadyops/issues/124)) ([875baf8](https://github.com/oaslananka/boardreadyops/commit/875baf82ae450c997523079454959d5820bc29b5))
* make webhook lifecycle store resolvable by Next ([#69](https://github.com/oaslananka/boardreadyops/issues/69)) ([44a219c](https://github.com/oaslananka/boardreadyops/commit/44a219c4335a771f9f4167db579485c1568d5137))
* quiet idempotent deploy cleanup ([#125](https://github.com/oaslananka/boardreadyops/issues/125)) ([7bf4078](https://github.com/oaslananka/boardreadyops/commit/7bf407809a3f73d427aa663bb3ca3bb4216467e3))
* relink repository installation on upsert ([7ec3820](https://github.com/oaslananka/boardreadyops/commit/7ec382006344bd0867d00678a4db8992fb72f2f0))
* restrict BoardReadyOps checks to enabled repositories ([ccec5d4](https://github.com/oaslananka/boardreadyops/commit/ccec5d4f7f0a90c7f927a59a9f9aa5f044c5b104))
* return pg query results ([79bf78b](https://github.com/oaslananka/boardreadyops/commit/79bf78b7a111257e0fbc971be877bbf0a42a681c))
* upsert PR webhook state before enqueue ([#98](https://github.com/oaslananka/boardreadyops/issues/98)) ([6a00f94](https://github.com/oaslananka/boardreadyops/commit/6a00f94d4697c98119b013dad37ad2152e502501))

## [1.7.2](https://github.com/oaslananka/boardreadyops/compare/v1.7.1...v1.7.2) (2026-06-28)


### Bug Fixes

* **ci:** rebuild dist in release-please regeneration step ([a8283df](https://github.com/oaslananka/boardreadyops/commit/a8283dfcbb49193cd3088ce818ee733df290a59a))
* **release:** prevent version leaks from breaking the release pipeline ([1def6ea](https://github.com/oaslananka/boardreadyops/commit/1def6ea834b69bdfb069c53434dd5a70396f4879))

## [1.7.1](https://github.com/oaslananka/boardreadyops/compare/v1.7.0...v1.7.1) (2026-06-27)


### Bug Fixes

* resolve GC duplicate code, coverage thresholds, stale dist bundle ([680f751](https://github.com/oaslananka/boardreadyops/commit/680f7514e2a06b867547e43a8e39a34f0e638104))

## [1.7.0](https://github.com/oaslananka/boardreadyops/compare/v1.6.2...v1.7.0) (2026-06-24)


### Features

* expand vendor fabrication profiles ([12ae7b5](https://github.com/oaslananka/boardreadyops/commit/12ae7b5fd560af923c20a6ba0a8dbd777ce1c801)), closes [#236](https://github.com/oaslananka/boardreadyops/issues/236)
* harden release channels and add agent planning output ([#241](https://github.com/oaslananka/boardreadyops/issues/241)) ([bc6ad51](https://github.com/oaslananka/boardreadyops/commit/bc6ad510ded21e1844aee3fa94b840e978bed637))
* harden report finding identity ([#248](https://github.com/oaslananka/boardreadyops/issues/248)) ([bc4a02f](https://github.com/oaslananka/boardreadyops/commit/bc4a02fb42ab63f116330d82e7c0478c8f5c4284))
* harden waiver governance ([974fa56](https://github.com/oaslananka/boardreadyops/commit/974fa56bd69c369ab7c8cb7173a3166ce1781b72))
* run KiCad jobsets during release prepare ([#246](https://github.com/oaslananka/boardreadyops/issues/246)) ([d82d847](https://github.com/oaslananka/boardreadyops/commit/d82d84751f527e6d16f597a122575ce00b52d78c))

## [1.6.2](https://github.com/oaslananka/boardreadyops/compare/v1.6.1...v1.6.2) (2026-06-23)


### Documentation

* regenerate release history for the 1.6.x releases ([#230](https://github.com/oaslananka/boardreadyops/issues/230)) ([5d06ca0](https://github.com/oaslananka/boardreadyops/commit/5d06ca0462f2ef3578a572441336bca805bb8956))

## [1.6.0](https://github.com/oaslananka/boardreadyops/compare/v1.5.2...v1.6.0) (2026-06-23)


### Features

* **action:** add app-style release review pull request comment ([#228](https://github.com/oaslananka/boardreadyops/issues/228)) ([f9f6960](https://github.com/oaslananka/boardreadyops/commit/f9f6960533b57643eb3d3a184277efa1dfa82815))
* **adapters:** add firmware contract adapter ecosystem with Arduino adapter ([#225](https://github.com/oaslananka/boardreadyops/issues/225)) ([2aae098](https://github.com/oaslananka/boardreadyops/commit/2aae0986d0e48c17a572254cc13208662078be32))
* **bom:** add RoHS/REACH compliance intelligence ([#224](https://github.com/oaslananka/boardreadyops/issues/224)) ([7d1a1db](https://github.com/oaslananka/boardreadyops/commit/7d1a1db2cac65a97bc913857673e859cdc0175c4))
* **cli:** add generate command for first-party KiCad outputs ([#211](https://github.com/oaslananka/boardreadyops/issues/211)) ([1e81a46](https://github.com/oaslananka/boardreadyops/commit/1e81a467b5c7aacb80b1676b6e577a6ad1f1cc8e))
* **core:** add configurable release policy engine ([#219](https://github.com/oaslananka/boardreadyops/issues/219)) ([a73a832](https://github.com/oaslananka/boardreadyops/commit/a73a832fc30181c0e231643b20646cd34f24d3c4))
* **core:** add waivers and approval workflow ([#220](https://github.com/oaslananka/boardreadyops/issues/220)) ([61507fa](https://github.com/oaslananka/boardreadyops/commit/61507fa84ecfa4e66111396d33f9c3031143a696))
* **release:** add manufacturer handoff package command ([#215](https://github.com/oaslananka/boardreadyops/issues/215)) ([42fb449](https://github.com/oaslananka/boardreadyops/commit/42fb4494af1cbb14bee564788723e6a13cbee7eb)), closes [#196](https://github.com/oaslananka/boardreadyops/issues/196)
* **release:** add release prepare workflow command ([#212](https://github.com/oaslananka/boardreadyops/issues/212)) ([b52c947](https://github.com/oaslananka/boardreadyops/commit/b52c9473fbb61d37cab34ad1277abe481cdd4925))
* **release:** add release-to-release diff engine ([#218](https://github.com/oaslananka/boardreadyops/issues/218)) ([1ad6cdd](https://github.com/oaslananka/boardreadyops/commit/1ad6cdd0ad3a6be65a6fb9db89c722200a3a587a)), closes [#199](https://github.com/oaslananka/boardreadyops/issues/199)
* **release:** add signed manifest provenance and verification ([#222](https://github.com/oaslananka/boardreadyops/issues/222)) ([a9e0945](https://github.com/oaslananka/boardreadyops/commit/a9e09454b401e54a108909dc54ef7c6b4c7d1707))
* **release:** upgrade evidence bundle to structured v2 release record ([#214](https://github.com/oaslananka/boardreadyops/issues/214)) ([99495b9](https://github.com/oaslananka/boardreadyops/commit/99495b94b152f3e6a5407617299ca90aba58459b)), closes [#195](https://github.com/oaslananka/boardreadyops/issues/195)
* **report:** add explainable vendor readiness score ([#216](https://github.com/oaslananka/boardreadyops/issues/216)) ([f7f4314](https://github.com/oaslananka/boardreadyops/commit/f7f431467725fff793fceff1690e3c38db833992))
* **report:** turn the HTML report into a release dashboard ([#217](https://github.com/oaslananka/boardreadyops/issues/217)) ([d3263d0](https://github.com/oaslananka/boardreadyops/commit/d3263d03a72f0c627bd61d86038fcc13993ac114)), closes [#198](https://github.com/oaslananka/boardreadyops/issues/198)
* **rules:** expand DFM/DFA rule corpus ([#223](https://github.com/oaslananka/boardreadyops/issues/223)) ([f343017](https://github.com/oaslananka/boardreadyops/commit/f3430176332260c744ac1dcdfa9cf4b1dfbc6058))


### Bug Fixes

* **ci:** align coverage trigger with measured paths and harden a11y check ([#221](https://github.com/oaslananka/boardreadyops/issues/221)) ([b9db68c](https://github.com/oaslananka/boardreadyops/commit/b9db68cc7119f25b7ef4aceb1d4a62f88e21d459))


### Documentation

* add golden demo and fixture corpus ([#227](https://github.com/oaslananka/boardreadyops/issues/227)) ([24e551d](https://github.com/oaslananka/boardreadyops/commit/24e551d4eed84281e87790b5115f8067388df446))

## [1.5.2](https://github.com/oaslananka/boardreadyops/compare/v1.5.1...v1.5.2) (2026-06-21)


### Documentation

* add DeepWiki badge ([f790a0a](https://github.com/oaslananka/boardreadyops/commit/f790a0a30da5aa0cc3e4f78336549caedcb4673b))

## [1.5.1](https://github.com/oaslananka/boardreadyops/compare/v1.5.0...v1.5.1) (2026-06-21)


### Bug Fixes

* **docs:** restore header source contrast ([830eb2d](https://github.com/oaslananka/boardreadyops/commit/830eb2dbb82aee9082987dd7b8eef10c2e3799de))
* **docs:** restore header source contrast ([cb47479](https://github.com/oaslananka/boardreadyops/commit/cb474793c2c837bbcb0ec28e21987f3c7abccf2d))

## [1.5.0](https://github.com/oaslananka/boardreadyops/compare/v1.4.6...v1.5.0) (2026-06-21)


### Features

* add first DFM and DFA rules ([#175](https://github.com/oaslananka/boardreadyops/issues/175)) ([18e4095](https://github.com/oaslananka/boardreadyops/commit/18e4095031cb6eb1c1bbaefc82fc26f765ff2e91))
* add hierarchical schematic graph ([#172](https://github.com/oaslananka/boardreadyops/issues/172)) ([f0de008](https://github.com/oaslananka/boardreadyops/commit/f0de008fa81b7f2abec36688eafc278b70a435c1)), closes [#157](https://github.com/oaslananka/boardreadyops/issues/157)
* add release evidence bundles ([131d6b6](https://github.com/oaslananka/boardreadyops/commit/131d6b6940560af0443c53c22e734c48fc914dff))
* add release evidence bundles ([f2210e8](https://github.com/oaslananka/boardreadyops/commit/f2210e875c5f7be51f28063bc17f74090ef33322))
* add typed KiCad project model ([#170](https://github.com/oaslananka/boardreadyops/issues/170)) ([c3fc247](https://github.com/oaslananka/boardreadyops/commit/c3fc247f39d7bb6b28bf4d8a9df74277d18ed79a)), closes [#156](https://github.com/oaslananka/boardreadyops/issues/156)
* add vendor profiles ([3bd1034](https://github.com/oaslananka/boardreadyops/commit/3bd1034db7862266b0b76fa66fa90953c42fb98c))
* add vendor profiles ([4615be6](https://github.com/oaslananka/boardreadyops/commit/4615be6c9a3cc16d8535f0e1cc3478c5779b720f))
* **core:** add plugin permission model ([#185](https://github.com/oaslananka/boardreadyops/issues/185)) ([b2ea35d](https://github.com/oaslananka/boardreadyops/commit/b2ea35d13c8f74276589ff4e99a973a72d960c26))
* **rules:** add firmware pin contract check ([#186](https://github.com/oaslananka/boardreadyops/issues/186)) ([6be16a3](https://github.com/oaslananka/boardreadyops/commit/6be16a306a86e4b7ce044e4e7cf9803c7a85c76a))


### Bug Fixes

* harden release, Node, and KiCad compatibility ([#168](https://github.com/oaslananka/boardreadyops/issues/168)) ([f94cb02](https://github.com/oaslananka/boardreadyops/commit/f94cb021b993995bff2ad10fef522422bbcdc098)), closes [#153](https://github.com/oaslananka/boardreadyops/issues/153) [#154](https://github.com/oaslananka/boardreadyops/issues/154) [#155](https://github.com/oaslananka/boardreadyops/issues/155) [#161](https://github.com/oaslananka/boardreadyops/issues/161)


### Performance

* reduce bundles and enforce headroom budgets ([#176](https://github.com/oaslananka/boardreadyops/issues/176)) ([db415e6](https://github.com/oaslananka/boardreadyops/commit/db415e696b512447c1558c71b63221be26931085))


### Documentation

* clarify release readiness positioning ([#182](https://github.com/oaslananka/boardreadyops/issues/182)) ([b59bfbb](https://github.com/oaslananka/boardreadyops/commit/b59bfbb83f6954552a82a76373783266f8f004de))
* improve dark navigation accessibility ([#187](https://github.com/oaslananka/boardreadyops/issues/187)) ([31d0c9f](https://github.com/oaslananka/boardreadyops/commit/31d0c9f6306d0cbb05aab32a2af311a2f4fc0f06))


### Tests

* expand mutation gates for parsers and manufacturing rules ([#181](https://github.com/oaslananka/boardreadyops/issues/181)) ([71be7f6](https://github.com/oaslananka/boardreadyops/commit/71be7f635c1a298256f5b95fad1379b7f77be6bc))


### CI

* avoid blocking on stale review threads ([#184](https://github.com/oaslananka/boardreadyops/issues/184)) ([15f0522](https://github.com/oaslananka/boardreadyops/commit/15f0522fccc3fd093d7a3a503e1cbb7bd35cfe40))
* route checks by change risk ([#183](https://github.com/oaslananka/boardreadyops/issues/183)) ([c4654b4](https://github.com/oaslananka/boardreadyops/commit/c4654b47272ed12d2f839be61b7b3e14eeddfbba))

## [1.4.6](https://github.com/oaslananka/boardreadyops/compare/v1.4.5...v1.4.6) (2026-06-16)


### Bug Fixes

* **cli:** remove unused exports flagged by knip ([830415a](https://github.com/oaslananka/boardreadyops/commit/830415a108035c333b26483dd7243480fdf637b2))

## [1.4.5](https://github.com/oaslananka/boardreadyops/compare/v1.4.4...v1.4.5) (2026-06-15)


### Bug Fixes

* **deps:** resolve transitive npm audit findings ([47845c0](https://github.com/oaslananka/boardreadyops/commit/47845c037c29585fcedd9cd829bde2b2940c8dfb))
* **deps:** update esbuild to 0.28.1 to fix GHSA-gv7w-rqvm-qjhr (high) ([ef014e0](https://github.com/oaslananka/boardreadyops/commit/ef014e099150c32f94f77c487cce0b51d31ec048))
* resolve CHANGELOG, pnpm 11.5.3, action output paths, refresh docs ([f4ab558](https://github.com/oaslananka/boardreadyops/commit/f4ab558da52726054fb6f9e1bc0e3872b0a20a7f))


### Code Refactoring

* **cli,report,docs:** split oversized modules, retire kicad plugin, refresh release docs ([936ec68](https://github.com/oaslananka/boardreadyops/commit/936ec68b53eb88306b8ab3a3437202b1c405bd88))

## [1.4.4](https://github.com/oaslananka/boardreadyops/compare/v1.4.3...v1.4.4) (2026-06-09)


### Bug Fixes

* add --repo flag to gh workflow run in release-please to avoid dispatch failure ([3190ec0](https://github.com/oaslananka/boardreadyops/commit/3190ec0973e37c21bf4ec0ac2e19823b57b70bed))
* **ci:** use INPUT_* env vars, align Node 24, build local tarball for PRs ([b5d85ba](https://github.com/oaslananka/boardreadyops/commit/b5d85ba4c9abecfd8a81871cca71ab63f25f7103))


### Documentation

* update stale version references to v1.4.3 ([6f66c4b](https://github.com/oaslananka/boardreadyops/commit/6f66c4b0f62af264cd594f3965906c51cedf6616))


### CI

* align branch protection ruleset with live GitHub configuration ([c1eb9e3](https://github.com/oaslananka/boardreadyops/commit/c1eb9e3053a11f3e157dd10f4a32150bd51fdd75))

## [1.4.3](https://github.com/oaslananka/boardreadyops/compare/v1.4.2...v1.4.3) (2026-06-05)


### Bug Fixes

* **ci:** restore npm publish release handoff ([#120](https://github.com/oaslananka/boardreadyops/issues/120)) ([45c41a0](https://github.com/oaslananka/boardreadyops/commit/45c41a05180148a09e1a5343d5d0ebb84778aada))
* **ci:** skip floating tags for manual npm backfills ([6fcb644](https://github.com/oaslananka/boardreadyops/commit/6fcb644301c7f53b6efffc3df0a585fe2ffefd2a))
* **ci:** support historical npm backfills ([#121](https://github.com/oaslananka/boardreadyops/issues/121)) ([0975629](https://github.com/oaslananka/boardreadyops/commit/0975629a260d90e245411b24e011cf220739bb94))
* regenerate dist bundles and release history for v1.4.2 ([#112](https://github.com/oaslananka/boardreadyops/issues/112)) ([4dd98c5](https://github.com/oaslananka/boardreadyops/commit/4dd98c5c8889815378e4d85a37fded76c0965479))

## [1.4.2](https://github.com/oaslananka/boardreadyops/compare/v1.4.1...v1.4.2) (2026-06-04)


### Bug Fixes

* regenerate dist bundles and release history for v1.4.1 ([2734365](https://github.com/oaslananka/boardreadyops/commit/2734365f459a7efdc0c5082bfd31de392f46270a))

## [1.4.1](https://github.com/oaslananka/boardreadyops/compare/v1.4.0...v1.4.1) (2026-06-03)


### Bug Fixes

* restore Unreleased section in CHANGELOG.md ([1c0da85](https://github.com/oaslananka/boardreadyops/commit/1c0da8525e5de5d3dc6cd75523f82e9dc93d8f61))
* restore Unreleased section in CHANGELOG.md ([05fbc8d](https://github.com/oaslananka/boardreadyops/commit/05fbc8d347d070b4afb6a43469839679d45d98ea))
* simulate unavailable kicad-cli in gate requirement test ([c19c0fc](https://github.com/oaslananka/boardreadyops/commit/c19c0fca85b1feb0e25fc863dfe1e9e29e78ee18))
* simulate unavailable kicad-cli in gate requirement test ([69d26b5](https://github.com/oaslananka/boardreadyops/commit/69d26b5d5e5547dd9acae2b6d110521df8d521b4))


### CI

* add branch protection ruleset for main ([a21a4ef](https://github.com/oaslananka/boardreadyops/commit/a21a4efc43b4418bdb55ac7551aec511a0691d67))
* add branch protection ruleset for main ([9f0367c](https://github.com/oaslananka/boardreadyops/commit/9f0367c2cc3f8ea94e7f2bae3eb7cfe2a90a842f))
* add branch protection ruleset for main ([#107](https://github.com/oaslananka/boardreadyops/issues/107)) ([a21a4ef](https://github.com/oaslananka/boardreadyops/commit/a21a4efc43b4418bdb55ac7551aec511a0691d67))

## [1.4.0](https://github.com/oaslananka/boardreadyops/compare/v1.3.0...v1.4.0) (2026-06-03)

### Features

- **cli:** define stable JSON diagnostics contract with status and exitCode ([b90be1a](https://github.com/oaslananka/boardreadyops/commit/b90be1af705127f3e7841a948b8d466891358292))

### Bug Fixes

- align UV_VERSION in publish-npm.yml and disable prerelease in release-please-config ([c64f1e3](https://github.com/oaslananka/boardreadyops/commit/c64f1e33683ef717bf7cbac27beec6c50b4ec743))
- repair CHANGELOG Unreleased positioning and regenerate dist/docs ([b90be1a](https://github.com/oaslananka/boardreadyops/commit/b90be1af705127f3e7841a948b8d466891358292))
- repair CHANGELOG Unreleased positioning and regenerate dist/docs after release-please merge ([d83cfb4](https://github.com/oaslananka/boardreadyops/commit/d83cfb4c483c13e4db874cbd8c146d6bb15af552))
- skip kicad-plugin integration tests when plugin dir not present ([327deca](https://github.com/oaslananka/boardreadyops/commit/327decafca9614b1728a6c0ba93447fb2591784c))
- update action-inputs-docs generator source to v1.3.0 so gc passes ([aa49679](https://github.com/oaslananka/boardreadyops/commit/aa49679442cea76b993c2ca2e95d6ad6b104b30a))

### Code Refactoring

- split more-coverage.test.ts into domain-specific coverage files ([b86b10b](https://github.com/oaslananka/boardreadyops/commit/b86b10bc58afdb74cd5d36a4604b52bba23e7fec))

### CI

- **docs:** replace manual Pages deploy with actions/deploy-pages@v5.0.0 ([161e58c](https://github.com/oaslananka/boardreadyops/commit/161e58c53bde149b73da73d5ac2e065f3ab57ab9))
- pin all workflow runners from ubuntu-latest to ubuntu-24.04 ([f60294f](https://github.com/oaslananka/boardreadyops/commit/f60294f078a775a6c2c2b31d6751c339c3210895))
- remove 4 redundant workflow files consolidated into security.yml and ci.yml ([79706e5](https://github.com/oaslananka/boardreadyops/commit/79706e59a955a1d4db33670e55cf54b4b89344dd))
## [1.3.0](https://github.com/oaslananka/boardreadyops/compare/v1.2.3...v1.3.0) (2026-06-03)

### Features

- **cli:** define stable JSON diagnostics contract with status and exitCode ([#103](https://github.com/oaslananka/boardreadyops/issues/103)) ([8147a1d](https://github.com/oaslananka/boardreadyops/commit/8147a1dddd7bb8f4684e3b95a72e8dda05448cc2))

## [1.2.3](https://github.com/oaslananka/boardreadyops/compare/v1.2.2...v1.2.3) (2026-06-03)

### Bug Fixes

- stabilize v1.2.2 release CI (dist, KiCad metadata, CHANGELOG) ([adb7bb1](https://github.com/oaslananka/boardreadyops/commit/adb7bb190ea1981a48d6ce968999355e0bb526f2))

### CI

- **ci:** add governance workflow concurrency ([b1a735e](https://github.com/oaslananka/boardreadyops/commit/b1a735ed27e81aa9f34e96ea1ccc0f0a9ed03f51)), closes [#100](https://github.com/oaslananka/boardreadyops/issues/100)

## [1.2.2](https://github.com/oaslananka/boardreadyops/compare/v1.2.1...v1.2.2) (2026-06-02)

### Bug Fixes

- stabilize v1.2.1 release automation ([#95](https://github.com/oaslananka/boardreadyops/issues/95)) ([3b493dd](https://github.com/oaslananka/boardreadyops/commit/3b493ddca01e7b01964697db66896ee7169eba13)), closes [#89](https://github.com/oaslananka/boardreadyops/issues/89)

### Documentation

- Normalize release history, generated plugin SDK API docs, and stale-doc verification ([#50](https://github.com/oaslananka/boardreadyops/issues/50)).

### CI

- Update UV_VERSION 0.9.14 to 0.11.16 ([#58](https://github.com/oaslananka/boardreadyops/issues/58)).
- Upgrade pnpm 11.1.3 to 11.3.0 ([#60](https://github.com/oaslananka/boardreadyops/issues/60)).
- Remove KiCad 9.x from integration and container matrices ([#59](https://github.com/oaslananka/boardreadyops/issues/59)).
- Enforce zizmor advisory scan by removing `continue-on-error` ([#61](https://github.com/oaslananka/boardreadyops/issues/61)).
- Extract docs Python dependencies to `docs/requirements.txt` ([#62](https://github.com/oaslananka/boardreadyops/issues/62)).

## [1.2.1](https://github.com/oaslananka/boardreadyops/compare/v1.2.0...v1.2.1) (2026-06-02)

### Bug Fixes

- **ci:** normalize compatibility matrix drift ([#82](https://github.com/oaslananka/boardreadyops/issues/82)) ([793e8ce](https://github.com/oaslananka/boardreadyops/commit/793e8cee6ac54ea438ef3f6544b5a21b01f261f7))

### Documentation

- plan docs toolchain lifecycle ([#86](https://github.com/oaslananka/boardreadyops/issues/86)) ([fe20a0e](https://github.com/oaslananka/boardreadyops/commit/fe20a0e75017df427008450893ee0f069025ea95))
- **release:** normalize release history and sdk api ([#87](https://github.com/oaslananka/boardreadyops/issues/87)) ([d5e0bad](https://github.com/oaslananka/boardreadyops/commit/d5e0badc822f899935e757bb58bdcb015ddd1744))

### Tests

- **ci:** stabilize Vitest timeout on Windows ([#81](https://github.com/oaslananka/boardreadyops/issues/81)) ([d38c8b1](https://github.com/oaslananka/boardreadyops/commit/d38c8b15aa70a50dc0b2cf55722e7e2070afec79))

## [1.2.0](https://github.com/oaslananka/boardreadyops/compare/v1.1.0...boardreadyopsv1.2.0) (2026-05-30)

### CI

- Add manual npm publish dispatch and release-tag retry paths ([11113be](https://github.com/oaslananka/boardreadyops/commit/11113be50f0d9b257321e3c54e2dff888858572b), [2132170](https://github.com/oaslananka/boardreadyops/commit/21321705df4f15c029af833b098775127a87dab6), [6b9b9e0](https://github.com/oaslananka/boardreadyops/commit/6b9b9e0d439de3c5bc657f0649bdd6698cdf2578)).
- Make npm publish retry idempotent and harden manual tag repair ([7aacbed](https://github.com/oaslananka/boardreadyops/commit/7aacbed67550e5da29d130082ec1e56194a2f205), [a791ffe](https://github.com/oaslananka/boardreadyops/commit/a791ffed7ce6dbba694c088185985dd230d2429a)).
- Add manual container publish dispatch for already-published versions ([704b2ec](https://github.com/oaslananka/boardreadyops/commit/704b2ec82794f69f69e485f9929d56e718cd3f79)).

### Documentation

- Record v1.1.0 package parity verification ([#69](https://github.com/oaslananka/boardreadyops/issues/69)).

### Dependencies

- Update knip to v6.14.2 and pin dependency versions ([#71](https://github.com/oaslananka/boardreadyops/issues/71), [3724c78](https://github.com/oaslananka/boardreadyops/commit/3724c787a953ad8653f6b37a4c87f6141bd9b366)).
- Update non-major Vitest and coverage packages to v4.1.7 ([#76](https://github.com/oaslananka/boardreadyops/issues/76)).

### Maintenance

- Refresh generated NOTICE artifacts after dependency updates ([f56bfac](https://github.com/oaslananka/boardreadyops/commit/f56bfac33ad3a633ed062c955ab526775769cfa8), [7e4cbba](https://github.com/oaslananka/boardreadyops/commit/7e4cbba3eead4c1078b2a3d16866abb85087c7aa)).

## [1.1.0](https://github.com/oaslananka/boardreadyops/compare/v1.0.2...v1.1.0) (2026-05-26)

### Features

- Add fabrication diffs in PR comments and validate the GitHub Action marketplace listing ([0d9dc32](https://github.com/oaslananka/boardreadyops/commit/0d9dc3281abe0139e2ab3113dbc6a83fe7fae817), [85a4dc7](https://github.com/oaslananka/boardreadyops/commit/85a4dc7476f904c197853143597b4297dfdc2244)).
- Add CLI fix automation, doctor diagnostics, and i18n infrastructure ([dad705b](https://github.com/oaslananka/boardreadyops/commit/dad705b24b260ec15feb4da8d25ad36e1e529f81), [514d606](https://github.com/oaslananka/boardreadyops/commit/514d606f7010539f3981bcb8f00de32ce447b015), [#21](https://github.com/oaslananka/boardreadyops/issues/21)).
- Add finding remediation metadata, gate semantics, suppressions, baselines, structured logging, notifier hooks, and multi-project workspace support ([1bca167](https://github.com/oaslananka/boardreadyops/commit/1bca1679ad5b66f61e9d093975996b36b7bc6bb9), [8c8a9bf](https://github.com/oaslananka/boardreadyops/commit/8c8a9bf38d1ce531bb05cb3b21924e640803e65e), [846357f](https://github.com/oaslananka/boardreadyops/commit/846357f58bd59ea6b36b887d7366f42abdbbbd1f), [6b10f13](https://github.com/oaslananka/boardreadyops/commit/6b10f13d9d1145220742752871ff1ad62304630e), [c535bed](https://github.com/oaslananka/boardreadyops/commit/c535bed352458b819141aafe89fc9d0e11374630), [8c27166](https://github.com/oaslananka/boardreadyops/commit/8c271668e5da3e6b268dbfd9c8c0c66171342463)).
- Add plugin SDK and loader plus the KiCad PCM editor plugin ([0589294](https://github.com/oaslananka/boardreadyops/commit/0589294b424709bfa97c14da049c7b5fd1e563c3), [96eb42a](https://github.com/oaslananka/boardreadyops/commit/96eb42a0f90aabb610f4b08914ec9629ec9206d0)).
- Add binary distribution and full container Action release pipelines ([485c25c](https://github.com/oaslananka/boardreadyops/commit/485c25c0157f568a227b348910d485f4926f79ed), [71f83b0](https://github.com/oaslananka/boardreadyops/commit/71f83b0fe8ffa0e3fd1dad1c4c2842915d2654c8)).
- Add accessible HTML reports, CycloneDX hardware SBOM output, enriched SARIF context, richer rule metadata, and manufacturing output explanations ([#20](https://github.com/oaslananka/boardreadyops/issues/20), [#31](https://github.com/oaslananka/boardreadyops/issues/31), [#17](https://github.com/oaslananka/boardreadyops/issues/17), [0773732](https://github.com/oaslananka/boardreadyops/commit/0773732d1755deac2eff5513830604fd2ee9badd), [533938c](https://github.com/oaslananka/boardreadyops/commit/533938ce475225a92b2ca61fda0c7caea00ab652)).

### Bug Fixes

- Emit configured JUnit reports ([ee4846f](https://github.com/oaslananka/boardreadyops/commit/ee4846f133eda36f69eb3e45ba67feb41d2d6875)).

### Documentation

- Add license compliance notices, structure verifier documentation, and contributing governance docs ([6087066](https://github.com/oaslananka/boardreadyops/commit/6087066b0f53a87639ca2a75dff4c55c6fd1b464), [cf14cf7](https://github.com/oaslananka/boardreadyops/commit/cf14cf7d690997c259ae500c920f35ee284fc7d3), [95852af](https://github.com/oaslananka/boardreadyops/commit/95852af2dcd6dd55f24ce826fa461028a3cb74d8)).
- Record clean consumer channel verification, reference synchronization, and copy-paste audit gates ([5667f1b](https://github.com/oaslananka/boardreadyops/commit/5667f1b5ce14dbd8888fd3e919109abc76655f51), [4efcd6d](https://github.com/oaslananka/boardreadyops/commit/4efcd6d73e2e0de15a39c745b1a67e6c7a4f9ce0), [d3e74b0](https://github.com/oaslananka/boardreadyops/commit/d3e74b08607767743bde22f90efb1e0a1a5fa58b)).

### Tests

- Align CLI version expectations, add fixture regression coverage, cover cross-platform paths, enforce docs accessibility, and add coverage and mutation gates ([90478fc](https://github.com/oaslananka/boardreadyops/commit/90478fc27f9617f1ee3821002416cfe382c30c1c), [e692578](https://github.com/oaslananka/boardreadyops/commit/e6925782e7a28fd18fae48e64d6d88338351328e), [#19](https://github.com/oaslananka/boardreadyops/issues/19), [da3a370](https://github.com/oaslananka/boardreadyops/commit/da3a370ff78498bce4b198084551ea2d16ee5504), [9446b77](https://github.com/oaslananka/boardreadyops/commit/9446b7763277dfb666429ac0dca0138c1c9d1994)).

### CI

- Enforce compatibility matrix drift, action example pinning, Node version coverage, Scorecard publishing, Trivy pin repair, binary release asset hardening, and release self-validation ([#33](https://github.com/oaslananka/boardreadyops/issues/33), [02b55c5](https://github.com/oaslananka/boardreadyops/commit/02b55c590b214c2d70692834b7d46ed3d6fbbbba), [aa52ed6](https://github.com/oaslananka/boardreadyops/commit/aa52ed6c007f96fcade6914f0467b195c4cb143e), [800feb1](https://github.com/oaslananka/boardreadyops/commit/800feb195a1850f6a49942036513e2ae85b818d3), [d8e7ac4](https://github.com/oaslananka/boardreadyops/commit/d8e7ac4b082054d8f2e2ef02a67eecb5d1e16626), [a049987](https://github.com/oaslananka/boardreadyops/commit/a04998799b5fbf3cbdc42ced1204ed6422a1818d), [8e5bdbd](https://github.com/oaslananka/boardreadyops/commit/8e5bdbd3d128c5a84caf04475392773e403a1469), [42a4a5d](https://github.com/oaslananka/boardreadyops/commit/42a4a5d396914278c1e0f9e2c3bf47cd257a7052)).

## [1.0.2](https://github.com/oaslananka/boardreadyops/compare/v1.0.1...v1.0.2) (2026-05-21)

### Maintenance

- Refresh generated artifacts and mark the CLI bundle executable ([1cdcdcf](https://github.com/oaslananka/boardreadyops/commit/1cdcdcf), [c77df5c](https://github.com/oaslananka/boardreadyops/commit/c77df5c)).
- Align release metadata for v1.0.2 ([15e7890](https://github.com/oaslananka/boardreadyops/commit/15e7890), [9210bca](https://github.com/oaslananka/boardreadyops/commit/9210bca)).

## [1.0.1](https://github.com/oaslananka/boardreadyops/compare/v1.0.0...v1.0.1) (2026-05-21)

### Maintenance

- Normalize npm package metadata and publish the v1.0.1 package correction ([2cd39e6](https://github.com/oaslananka/boardreadyops/commit/2cd39e6), [02ff84a](https://github.com/oaslananka/boardreadyops/commit/02ff84a)).

## [1.0.0](https://github.com/oaslananka/boardreadyops/releases/tag/v1.0.0) (2026-05-21)

### Added

- Initial BoardReadyOps CLI and GitHub Action release for KiCad hardware production-readiness checks.
- KiCad DRC/ERC normalization, BOM checks, pinmap validation, manufacturing checks, design sanity checks, release preflight rules, and JSON/SARIF/Markdown/JUnit report outputs.
- Node 24 GitHub Action runtime, committed CLI/action bundles, coverage gates, mutation testing, property tests, SBOM generation, Gitleaks, OSV, CodeQL, Scorecard, Trivy, and npm provenance release workflows.
