/** Plain names of the checks. The titles of the rules describe the problem, not the check. */
const CHECK_NAMES = new Map<string, string>([
  ["bom.compliance", "RoHS and REACH data"],
  ["bom.dnp-consistency", "Parts that are not fitted"],
  ["bom.eol-detection", "Discontinued parts"],
  ["bom.evidence", "Parts list"],
  ["bom.footprint-mismatch", "Footprints in the parts list"],
  ["bom.identity-conflicts", "Conflicting part data"],
  ["bom.lifecycle", "Lifecycle of parts"],
  ["bom.missing-mpn", "Manufacturer part numbers"],
  ["bom.risk-score", "Supply risk of parts"],
  ["bom.single-source", "Parts with one supplier"],
  ["bom.unknown-lifecycle", "Parts with unknown lifecycle"],
  ["bom.variant-consistency", "Variants in the parts list"],
  ["design.board-outline", "Board outline"],
  ["design.copper-balance", "Copper balance"],
  ["design.unique-references", "Reference designators"],
  ["drc.kicad", "KiCad design rules"],
  ["erc.kicad", "KiCad electrical rules"],
  ["firmware.arduino-pin-contract", "Arduino pins"],
  ["firmware.dependency-identification", "Firmware dependencies"],
  ["firmware.esp-idf-pin-contract", "ESP-IDF pins"],
  ["firmware.platformio-pin-contract", "PlatformIO pins"],
  ["firmware.stm32cubemx-pin-contract", "STM32CubeMX pins"],
  ["firmware.zephyr-pin-contract", "Zephyr pins"],
  ["manufacturing.assembly-sides", "Assembly sides"],
  ["manufacturing.board-edge-clearance", "Copper at the board edge"],
  ["manufacturing.dfm-pin1-markers", "Pin 1 markers"],
  ["manufacturing.dfm-polarity-markers", "Polarity markers"],
  ["manufacturing.dfm-silkscreen-over-pad", "Silkscreen on pads"],
  ["manufacturing.drill-coverage", "Drill file"],
  ["manufacturing.fab-notes", "Fabrication notes"],
  ["manufacturing.fiducials", "Fiducials"],
  ["manufacturing.jobset-outputs", "KiCad jobset files"],
  ["manufacturing.layer-stackup", "Layer stackup"],
  ["manufacturing.mask-coverage", "Solder mask files"],
  ["manufacturing.outputs-present", "Manufacturing files"],
  ["manufacturing.package-completeness", "Release package"],
  ["manufacturing.panel-sanity", "Panel files"],
  ["manufacturing.paste-coverage", "Solder paste files"],
  ["manufacturing.position-coverage", "Placement file"],
  ["manufacturing.test-points", "Test points"],
  ["manufacturing.tooling-holes", "Tooling holes"],
  ["pinmap.collision", "Duplicate pins in the pin map"],
  ["pinmap.net-label", "Net labels in the pin map"],
  ["pinmap.unmapped-pin", "Pins missing from the pin map"],
  ["pinmap.verify", "Nets in the pin map"],
  ["release.artifact-provenance", "Origin of the manufacturing files"],
  ["release.changelog-present", "Changelog"],
  ["release.revision-set", "Board revision"],
  ["release.tag-matches-revision", "Git tag and revision"],
  ["release.version-format", "Revision format"],
]);

/** The name of a check in the report, also for rules of plugins. */
export function checkName(ruleId: string): string {
  return CHECK_NAMES.get(ruleId) ?? readableId(ruleId);
}

/** "acme.track-width_check" becomes "Track width check". */
export function readableId(ruleId: string): string {
  const words = ruleId.slice(ruleId.lastIndexOf(".") + 1).replaceAll(/[-_]/gu, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
