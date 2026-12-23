---
id: bom.missing-mpn
severity-default: high
applies-to:
  - bom
  - schematic
config-keys:
  - rules.bom.missing-mpn.ignore-refs
---

# bom.missing-mpn

## What It Checks

Checks populated BOM and schematic rows for missing manufacturer part numbers.

## When It Fires

Fires when a populated BOM row has no MPN and the reference is not ignored. The first-run default profile groups missing MPNs into one low-severity finding per project instead of one high-severity finding per row.

## Configuration Example

```yaml
version: 1
rules:
  bom.missing-mpn:
    enabled: true
    severity: high
```

## JSON Finding Details Shape

```text
{ reference } for standard per-row findings, or { references, total } for a first-run grouped finding
```

## Report Context

Use this finding to decide whether the design package is ready for review, fabrication, or release. BoardReadyOps reports the condition and leaves design edits to the owning workflow.
