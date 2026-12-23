---
id: erc.kicad
severity-default: high
applies-to:
  - schematic
config-keys:
  - kicad-cli
  - require-kicad
  - rules.erc
---

# erc.kicad

## What It Checks

Runs KiCad schematic electrical-rule checks and normalizes their diagnostics into findings.

## When It Fires

Fires for every KiCad ERC diagnostic in the JSON report. A violation that is excluded in the KiCad project is still listed, with severity info and "(excluded in KiCad)" after its message. It does not fail a run, a gate or a `forbid-rules` policy, and `plan` and `fix` propose nothing for it. Severity settings do not raise it.

## Configuration Example

```yaml
version: 1
rules:
  erc.kicad:
    enabled: true
    severity: high
```

## JSON Finding Details Shape

```text
{ source: 'kicad-cli', diagnostic: <KiCad diagnostic object> }
```

## Report Context

Use this finding to decide whether the design package is ready for review, fabrication, or release. BoardReadyOps reports the condition and leaves design edits to the owning workflow.
