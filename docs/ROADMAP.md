# BoardReadyOps Roadmap

BoardReadyOps tells a hardware engineer what is wrong with a KiCad board before it is ordered, where it is on the board, and how to fix it. It runs on your own computer or in your own CI.

This page is a short copy of the roadmap. It is **not** a third roadmap authority: [#758](https://github.com/oaslananka/boardreadyops/issues/758) is the canonical product roadmap, and when the two disagree the issue wins. Shipped versions are listed in [Releases](https://github.com/oaslananka/boardreadyops/releases). The hosted dashboard is not being extended for now.

## Done in the source, released after 1.75.0

### Results that can be trusted

- KiCad reports are read completely, without false findings ([#1753](https://github.com/oaslananka/boardreadyops/issues/1753))
- Findings know their place on the board ([#1754](https://github.com/oaslananka/boardreadyops/issues/1754))
- One failing check does not hide the others ([#1755](https://github.com/oaslananka/boardreadyops/issues/1755))
- A first run needs no configuration ([#1756](https://github.com/oaslananka/boardreadyops/issues/1756))
- Plain explanations and concrete fixes ([#1757](https://github.com/oaslananka/boardreadyops/issues/1757))
- Vulnerable dependencies ([#1768](https://github.com/oaslananka/boardreadyops/issues/1768))

### See the board

- Board drawings and pictures ([#1758](https://github.com/oaslananka/boardreadyops/issues/1758))
- [Board report](reports/html.md) ([#1759](https://github.com/oaslananka/boardreadyops/issues/1759))
- [One command](cli.md#one-command) ([#1760](https://github.com/oaslananka/boardreadyops/issues/1760))
- Time to the first result ([#1765](https://github.com/oaslananka/boardreadyops/issues/1765))

### Part of the daily work

- Pull request comment with the changed board ([#1761](https://github.com/oaslananka/boardreadyops/issues/1761))
- [Live report while editing](cli.md#watch-a-project) ([#1762](https://github.com/oaslananka/boardreadyops/issues/1762))
- Fabrication order package ([#1763](https://github.com/oaslananka/boardreadyops/issues/1763))

### Where engineers already are

- KiCad 11 ([#1764](https://github.com/oaslananka/boardreadyops/issues/1764)); see the [support matrix](support-matrix.md) for what is tested
- Checks from kicad-mcp-pro ([#1766](https://github.com/oaslananka/boardreadyops/issues/1766))
- [Button inside KiCad](how-to/kicad-plugin.md) ([#1769](https://github.com/oaslananka/boardreadyops/issues/1769))

## Now

- README, website and documentation ([#1767](https://github.com/oaslananka/boardreadyops/issues/1767))

## Later

- [#757](https://github.com/oaslananka/boardreadyops/issues/757) — clause-oriented evidence projection
- [#42](https://github.com/oaslananka/boardreadyops/issues/42) and [#44](https://github.com/oaslananka/boardreadyops/issues/44) stay open for the running hosted service

## What has not been verified

- **Complete.** [#770](https://github.com/oaslananka/boardreadyops/issues/770), paste/stencil, mask and board-edge manufacturing checks.
- Source-to-export attestation tracking ([#771](https://github.com/oaslananka/boardreadyops/issues/771)) is closed. Independent customer-run and signed-handoff acceptance has not been done ([#1197](https://github.com/oaslananka/boardreadyops/issues/1197) was closed as not planned), so matching exported files are not proof that they came from the reviewed source.

## Rules

- A wrong result is fixed before a new feature.
- The tool never says that a board is certified or that a manufacturer has accepted it.
- Design files stay with the user.

## Contributing

Discuss scope on [#758](https://github.com/oaslananka/boardreadyops/issues/758) or on the implementation issue, and follow the [Contributing guide](../CONTRIBUTING.md). Do not create a parallel roadmap document.
