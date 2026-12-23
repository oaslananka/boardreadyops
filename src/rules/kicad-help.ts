import type { FixSuggestion } from "../core/findings.js";

export interface KicadHelp {
  title: string;
  consequence: string;
  steps: string[];
}

// Keys are the settings keys of KiCad 10.0.9 DRC and ERC items (the `rule_severities`
// in a newly created .kicad_pro, the `ignored_checks` and `type` values of DRC/ERC
// reports, and the internal item types that reports can emit).
export const kicadHelp: Record<string, KicadHelp> = {
  // DRC: electrical
  unconnected_items: {
    title: "Net has a missing connection",
    consequence: "The net is split, so the circuit will not work as intended.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to locate the two copper items.",
      "Route a track, place a via, or refill zones to join them.",
    ],
  },
  shorting_items: {
    title: "Copper shorts two different nets",
    consequence: "Two nets joined by copper can malfunction or damage powered parts.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to locate the colliding items.",
      "Move or narrow the copper so the nets stay apart, or use a net tie if the short is intentional.",
    ],
  },
  clearance: {
    title: "Copper closer than the net clearance",
    consequence: "Too little gap between nets can cause solder bridges or leakage on the finished board.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to highlight the minimum clearance path.",
      "Use Inspect → Clearance Resolution to see the required clearance, then move or narrow the copper to meet it.",
    ],
  },
  creepage: {
    title: "Copper closer than the creepage distance",
    consequence: "A short surface path between nets can leak or flash over in humid or high-voltage use.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to highlight the creepage path.",
      "Increase the surface distance between the nets, or set the creepage constraint in File → Board Setup → Design Rules → Custom Rules.",
    ],
  },
  tracks_crossing: {
    title: "Tracks of different nets cross",
    consequence: "The two nets are shorted where the tracks overlap.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to locate the crossing.",
      "Route one track on another copper layer or move it so the nets do not overlap.",
    ],
  },
  via_dangling: {
    title: "Via is unused or connected on one layer only",
    consequence:
      "A dangling via usually has no electrical effect, though it adds a drill and can mark a missing connection.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to see the via.",
      "Connect the via to copper on the intended layers, or delete it if it is not needed.",
    ],
  },
  track_dangling: {
    title: "Track has an unconnected end",
    consequence: "A dangling track end is usually harmless, but it can mark a connection that was never finished.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to locate the endpoint.",
      "Connect the end to a pad, via, or track, or delete the unused stub.",
    ],
  },
  starved_thermal: {
    title: "Thermal relief has too few spokes",
    consequence: "A pad with too few thermal spokes can be hard to solder or unsolder because the zone drains heat.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to see the pad.",
      "Move the pad or zone, widen the thermal spokes, or add a short track from the pad into the zone; then choose Edit → Fill All Zones.",
    ],
  },

  // DRC: design for manufacturing
  copper_edge_clearance: {
    title: "Copper too close to the board edge",
    consequence: "Routing can nick the copper or leave it exposed at the cut edge, which may cause opens or shorts.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to locate the copper near Edge.Cuts.",
      "Use Inspect → Clearance Resolution to see the required edge clearance, then move the copper or the outline to meet it.",
    ],
  },
  hole_clearance: {
    title: "Copper too close to a drilled hole",
    consequence: "The drill can nick nearby copper or leave too little insulation around the hole.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Use Inspect → Clearance Resolution to see the required hole clearance, then move the copper or the hole.",
    ],
  },
  hole_to_hole: {
    title: "Drilled holes too close together",
    consequence: "Close drills can break the drill bit or leave a weak web of laminate between holes.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to locate the holes.",
      "Increase the spacing between the holes to meet the limit in File → Board Setup → Design Rules → Constraints.",
    ],
  },
  holes_co_located: {
    title: "Drilled holes at the same location",
    consequence: "Drilling the same spot twice can break the bit or damage the pad and laminate.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Move or delete the duplicate pad or via so only one hole remains at that location.",
    ],
  },
  track_width: {
    title: "Track outside the allowed width range",
    consequence: "A track below the fab minimum may etch away or carry less current than expected.",
    steps: [
      "In PCB Editor, select the track and choose Edit → Edit Track & Via Properties… to set an allowed width.",
      "Check the minimum track width in File → Board Setup → Design Rules → Constraints.",
    ],
  },
  track_angle: {
    title: "Angle between track segments is out of range",
    consequence:
      "Sharp bends are usually harmless on ordinary boards, but can cause acid traps or impedance steps on fine or high-speed routing.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Reroute the corner at an allowed angle, or review the angle constraint in File → Board Setup → Design Rules → Custom Rules.",
    ],
  },
  track_segment_length: {
    title: "Track segment length is out of range",
    consequence: "Very short or long segments are usually a routing artifact, but can affect length tuning accuracy.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Split or merge track segments, or review the constraint in File → Board Setup → Design Rules → Custom Rules.",
    ],
  },
  annular_width: {
    title: "Pad or via annular ring too thin",
    consequence: "A thin annular ring can break during drilling or plating, opening the connection to the layer.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Increase the pad or via diameter, or reduce the drill in the Pad Properties dialog or Edit → Edit Track & Via Properties….",
    ],
  },
  drill_out_of_range: {
    title: "Drilled hole outside the fab size range",
    consequence:
      "An undersized drill can break bits or fail to plate reliably; an oversized hole may exceed the process.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Change the drill in the Pad Properties dialog or Edit → Edit Track & Via Properties… to meet File → Board Setup → Design Rules → Constraints.",
    ],
  },
  via_diameter: {
    title: "Via diameter outside the allowed range",
    consequence: "An undersized via may not plate reliably; an oversized via uses unnecessary board area.",
    steps: [
      "In PCB Editor, select the via and choose Edit → Edit Track & Via Properties… to set an allowed diameter.",
      "Check the minimum via diameter in File → Board Setup → Design Rules → Constraints.",
    ],
  },
  microvia_drill_out_of_range: {
    title: "Micro via drill outside the fab range",
    consequence: "A laser-drilled micro via outside the process range may not form a reliable connection.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Change the micro via drill in Edit → Edit Track & Via Properties… to meet File → Board Setup → Design Rules → Constraints.",
    ],
  },
  courtyards_overlap: {
    title: "Footprint courtyards overlap",
    consequence: "Parts whose courtyards overlap may collide during assembly or leave no room for rework.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to identify the footprints.",
      "Move the footprints apart so their courtyards do not intersect.",
    ],
  },
  missing_courtyard: {
    title: "Footprint has no courtyard",
    consequence:
      "Ignored by default and usually harmless, but KiCad cannot check that footprint for collisions with other parts.",
    steps: [
      "In Footprint Editor, draw the part outline on F.Courtyard or B.Courtyard.",
      "In PCB Editor, choose Tools → Update Footprints from Library… if the library copy already has a courtyard.",
    ],
  },
  malformed_courtyard: {
    title: "Footprint courtyard is not closed",
    consequence: "An open courtyard cannot be used reliably to check clearance between parts.",
    steps: [
      "In Footprint Editor, close the shapes on F.Courtyard or B.Courtyard.",
      "In PCB Editor, choose Tools → Update Footprints from Library… if the library copy is correct.",
    ],
  },
  invalid_outline: {
    title: "Board outline is malformed",
    consequence: "An open or self-intersecting Edge.Cuts outline can confuse routing and fabrication tooling.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to locate the bad edge.",
      "Close the outline on Edge.Cuts so each shape is closed and does not intersect itself or another shape.",
    ],
  },
  copper_sliver: {
    title: "Small wedge of copper detected",
    consequence: "Thin copper slivers can etch away or detach and cause an open or a short during fabrication.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to see the sliver.",
      "Adjust the zone outline, thermal relief, or track geometry to remove the wedge, then choose Edit → Fill All Zones.",
    ],
  },
  solder_mask_bridge: {
    title: "Solder mask opening bridges two nets",
    consequence: "Without solder mask between them, solder can bridge the two nets during assembly.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to see the shared opening.",
      "Increase the pad solder mask margin in the Pad Properties dialog or File → Board Setup → Solder Mask/Paste.",
    ],
  },
  connection_width: {
    title: "Copper connection necks down too far",
    consequence: "A narrow neck between copper areas can carry less current and may etch inconsistently.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to locate the neck.",
      "Widen the copper connection or check the minimum in File → Board Setup → Design Rules → Constraints.",
    ],
  },
  track_on_post_machined_layer: {
    title: "Track connected to a backdrilled layer",
    consequence: "Backdrilling removes the pad or via barrel on that layer, so the track connection is lost.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Inspect the backdrill settings in the Pad Properties dialog and reroute the track off the removed layer.",
    ],
  },
  track_not_centered_on_via: {
    title: "Track endpoint is off the via center",
    consequence: "Ignored by default; the length tuner will not report an accurate length for that track.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Snap the track endpoint to the via center; snapping settings are in Preferences → PCB Editor → Editing Options.",
    ],
  },
  tuning_profile_track_geometries: {
    title: "Track geometry differs from tuning profile",
    consequence: "Ignored by default; a width or gap mismatch changes the tuned impedance of the trace.",
    steps: [
      "In PCB Editor, open File → Board Setup → Design Rules → Tuning Profiles to check the target width and gap.",
      "Select the track and choose Edit → Edit Track & Via Properties… to match the profile.",
    ],
  },

  // DRC: schematic parity
  duplicate_footprints: {
    title: "Duplicate footprint references",
    consequence: "Two footprints with the same reference make the BOM and netlist matching ambiguous.",
    steps: [
      "In PCB Editor, choose Tools → Update PCB from Schematic… to resync references, or edit the footprint Reference field.",
    ],
  },
  missing_footprint: {
    title: "Footprint missing from the board",
    consequence: "A symbol in the schematic has no PCB footprint, so the part will not be assembled.",
    steps: ["In PCB Editor, choose Tools → Update PCB from Schematic… to place the missing footprint."],
  },
  extra_footprint: {
    title: "Footprint not in the schematic",
    consequence: "A board-only footprint may be populated by mistake or omitted from the BOM.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to identify the footprint.",
      "Remove the extra footprint, or add a matching symbol to the schematic and choose Tools → Update PCB from Schematic…",
    ],
  },
  footprint_symbol_mismatch: {
    title: "Footprint attributes differ from symbol",
    consequence: "BOM or assembly data can be out of sync between the schematic and the board.",
    steps: [
      "In PCB Editor, choose Tools → Update PCB from Schematic… if the schematic is correct, or Tools → Update Schematic from PCB if the board is correct.",
    ],
  },
  footprint_filters_mismatch: {
    title: "Footprint does not match symbol filters",
    consequence: "Ignored by default; the assigned footprint may not be the package the symbol expects.",
    steps: [
      "In Schematic Editor, open the symbol properties and review its footprint filters.",
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to identify the footprint.",
    ],
  },
  footprint_symbol_field_mismatch: {
    title: "Footprint field disagrees with symbol field",
    consequence: "Fields such as Value or MPN can differ between the board and the BOM.",
    steps: ["In PCB Editor, choose Tools → Update PCB from Schematic… to sync fields from the schematic."],
  },
  net_conflict: {
    title: "Pad net disagrees with schematic",
    consequence: "The board netlist differs from the schematic, so the assembled circuit may be wired wrong.",
    steps: [
      "In PCB Editor, choose Tools → Update PCB from Schematic… to sync pad nets.",
      "If the board is authoritative, choose Tools → Update Schematic from PCB to sync the schematic.",
    ],
  },

  // DRC: signal integrity
  length_out_of_range: {
    title: "Track length outside the tuning range",
    consequence: "A length outside the target may miss the timing or impedance budget of a tuned net.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to see the track length.",
      "Adjust the route length, or review the constraint in File → Board Setup → Design Rules → Custom Rules.",
    ],
  },
  skew_out_of_range: {
    title: "Skew between tuned tracks is too large",
    consequence: "Large length skew can cause timing mismatch between signals in a matched group.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to see the skew.",
      "Length-tune the shorter track, or review the constraint in File → Board Setup → Design Rules → Custom Rules.",
    ],
  },
  too_many_vias: {
    title: "Via count outside the tuning range",
    consequence: "Extra or missing vias add discontinuities and cost, and may reflect on a tuned connection.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to see the via count.",
      "Add or remove vias, or review the constraint in File → Board Setup → Design Rules → Custom Rules.",
    ],
  },
  diff_pair_gap_out_of_range: {
    title: "Differential pair gap outside range",
    consequence: "A gap away from the target changes the pair impedance and can degrade signal quality.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to see the pair gap.",
      "Adjust the coupled segment spacing, or review the constraint in File → Board Setup → Design Rules → Custom Rules.",
    ],
  },
  diff_pair_uncoupled_length_too_long: {
    title: "Differential pair uncoupled length too long",
    consequence: "Long uncoupled sections can cause impedance discontinuities and skew on a high-speed pair.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to locate the uncoupled section.",
      "Route the pair closer together, or review the constraint in File → Board Setup → Design Rules → Custom Rules.",
    ],
  },

  // DRC: readability
  silk_overlap: {
    title: "Silkscreen overlaps other silkscreen",
    consequence: "It may be hard to read; the board still works.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Move or resize the silkscreen text with Edit → Edit Text & Graphics Properties… so it does not collide.",
    ],
  },
  silk_over_copper: {
    title: "Silkscreen overlaps a solder mask opening",
    consequence:
      "Silkscreen printed over bare copper or substrate may flake off or be dropped by the fab; the board still works.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Move the silkscreen with Edit → Edit Text & Graphics Properties… so it sits over solder mask.",
    ],
  },
  silk_edge_clearance: {
    title: "Silkscreen clipped by the board edge",
    consequence:
      "Part of the silkscreen will be cut off at the board edge; it is cosmetic and does not affect function.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Move the silkscreen inward with Edit → Edit Text & Graphics Properties….",
    ],
  },
  text_height: {
    title: "Text height outside the allowed range",
    consequence: "Text below the fab minimum may be illegible on the finished board.",
    steps: [
      "In PCB Editor, select the text and choose Edit → Edit Text & Graphics Properties… to adjust its height.",
      "Check the minimum in File → Board Setup → Design Rules → Constraints.",
    ],
  },
  text_thickness: {
    title: "Text stroke too thin or too thick",
    consequence: "Very thin strokes may not print clearly on silkscreen.",
    steps: [
      "In PCB Editor, select the text and choose Edit → Edit Text & Graphics Properties… to adjust its thickness.",
      "Check the minimum in File → Board Setup → Design Rules → Constraints.",
    ],
  },
  mirrored_text_on_front_layer: {
    title: "Mirrored text on the front side",
    consequence: "The text reads backwards from the front of the board; it is cosmetic.",
    steps: ["In PCB Editor, select the text and choose Edit → Edit Text & Graphics Properties… to turn off mirroring."],
  },
  nonmirrored_text_on_back_layer: {
    title: "Back-side text is not mirrored",
    consequence: "The text reads backwards from the back of the board; it is cosmetic.",
    steps: ["In PCB Editor, select the text and choose Edit → Edit Text & Graphics Properties… to enable mirroring."],
  },

  // DRC: miscellaneous
  items_not_allowed: {
    title: "Item placed in a forbidden area",
    consequence: "A keepout or custom rule blocks this item, so clearance or manufacturing rules may be violated.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to locate the item.",
      "Move the item outside the rule area, or review the rule in File → Board Setup → Design Rules → Custom Rules.",
    ],
  },
  text_on_edge_cuts: {
    title: "Text or graphic drawn on Edge.Cuts",
    consequence: "Fabrication tools may treat all Edge.Cuts graphics as the board outline and cut the wrong path.",
    steps: [
      "In PCB Editor, select the item and choose Edit → Edit Text & Graphics Properties… to move it to a silkscreen or documentation layer.",
      "Check the outline with Inspect → Design Rules Checker.",
    ],
  },
  zones_intersect: {
    title: "Copper zones of different nets overlap",
    consequence: "The overlapping fill shorts the two nets.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to see the overlapping zones.",
      "Adjust the zone outlines or priorities in the Zone Properties dialog, then choose Edit → Fill All Zones.",
    ],
  },
  isolated_copper: {
    title: "Isolated island of copper fill",
    consequence:
      "An unconnected copper island is usually harmless, but it can affect plating or later short during rework.",
    steps: [
      "In PCB Editor, choose Edit → Fill All Zones to see whether the island disappears.",
      "In Zone Properties, use Remove islands or connect the island to its net with a track or via.",
    ],
  },
  footprint: {
    title: "Footprint definition is invalid",
    consequence: "Broken net-tie groups in the footprint can leave pads shorted or unconnected incorrectly.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Open the footprint in Footprint Editor and correct its net-tie pad groups.",
    ],
  },
  padstack: {
    title: "Pad stack has questionable settings",
    consequence: "Unusual pad copper, mask, or paste layers can cause soldering defects or an unplated hole.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Open the Pad Properties dialog and correct the pad layers and drill settings.",
    ],
  },
  padstack_invalid: {
    title: "Pad stack is not valid",
    consequence: "An invalid pad stack may not fabricate or plate as intended.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Open the Pad Properties dialog and correct the layer set or drill settings.",
    ],
  },
  pth_inside_courtyard: {
    title: "Plated hole inside another footprint",
    consequence: "A plated hole under a neighbouring part can prevent placement or short to that part.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Move the footprints apart so the plated hole lies outside the other courtyard.",
    ],
  },
  npth_inside_courtyard: {
    title: "Non-plated hole inside another footprint",
    consequence: "A locating or mounting hole under a neighbouring part can block placement or assembly.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Move the hole or footprint so the non-plated hole lies outside the other courtyard.",
    ],
  },
  item_on_disabled_layer: {
    title: "Item on a disabled copper layer",
    consequence: "Copper on a layer missing from the stackup is not manufactured, so its connection is lost.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Move the item to an enabled copper layer, or enable the layer in File → Board Setup → Physical Stackup.",
    ],
  },
  unresolved_variable: {
    title: "Text variable is not defined",
    consequence: "KiCad prints the unresolved variable text instead of its value.",
    steps: [
      "In PCB Editor, open File → Board Setup → Text & Graphics → Text Variables and define the missing variable.",
      "In Schematic Editor, open File → Schematic Setup → Project → Text Variables and define the missing variable.",
    ],
  },
  assertion_failure: {
    title: "Custom DRC rule assertion failed",
    consequence: "A custom rule expression did not evaluate, so that check may not have protected the board.",
    steps: ["In PCB Editor, open File → Board Setup → Design Rules → Custom Rules and inspect the reported rule."],
  },
  generic_warning: {
    title: "Custom DRC rule warning",
    consequence: "A condition defined by a project-specific DRC rule was met; the impact depends on that rule.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to read the rule message.",
      "Review the rule in File → Board Setup → Design Rules → Custom Rules.",
    ],
  },
  generic_error: {
    title: "Custom DRC rule error",
    consequence: "A condition defined by a project-specific DRC rule was met; the impact depends on that rule.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation to read the rule message.",
      "Review the rule in File → Board Setup → Design Rules → Custom Rules.",
    ],
  },
  footprint_type_mismatch: {
    title: "Footprint component type disagrees with pads",
    consequence: "Ignored by default; a wrong SMD or through-hole type can confuse assembly and DFM checks.",
    steps: ["In Footprint Editor, open Footprint Properties and set the component type to match the pads."],
  },
  lib_footprint_issues: {
    title: "Footprint not found in an active library",
    consequence:
      "The footprint is embedded in the board, so the design itself still works, but library updates and comparisons are unavailable.",
    steps: [
      "In PCB Editor, select Preferences → Manage Footprint Libraries… to enable the library.",
      "Use Tools → Update Footprints from Library… once the correct library is available.",
    ],
  },
  lib_footprint_mismatch: {
    title: "Footprint differs from the library copy",
    consequence: "The board may miss library fixes, or the library copy may differ from what was intended.",
    steps: [
      "In PCB Editor, select Inspect → Compare Footprint With Library to review the differences.",
      "Choose Tools → Update Footprints from Library… if the library copy is correct.",
    ],
  },
  through_hole_pad_without_hole: {
    title: "Through-hole pad has no drill",
    consequence: "A pad marked through-hole with no hole will not accept a through-hole lead.",
    steps: [
      "In PCB Editor, select Inspect → Design Rules Checker and click the violation.",
      "Open the Pad Properties dialog and add the drill, or change the pad type to SMD.",
    ],
  },
  missing_tuning_profile: {
    title: "Tuned track has no tuning profile",
    consequence: "Without a profile, the length tuner cannot check or tune that trace to its target.",
    steps: [
      "In PCB Editor, open File → Board Setup → Design Rules → Tuning Profiles and assign a profile to the net class.",
    ],
  },

  // ERC: connections
  pin_not_connected: {
    title: "Symbol pin is not connected",
    consequence: "An unconnected pin can leave an input floating or a power pin unpowered.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation to locate the pin.",
      "Wire the pin to its net, or place a no-connect flag if it is intentionally unused.",
    ],
  },
  pin_not_driven: {
    title: "Input pin has no driving output",
    consequence: "The input may float to an unknown logic state in the circuit.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation to find the input.",
      "Connect a driving output or bidirectional pin, or review File → Schematic Setup → Electrical Rules → Pin Conflicts Map.",
    ],
  },
  power_pin_not_driven: {
    title: "Input power pin has no power output",
    consequence:
      "This is usually harmless: it appears when power enters through a connector or passive part because KiCad cannot see a source there, but it can also mean a supply is really not connected.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation, then check that the net really reaches a supply.",
      "If the net does reach a supply, place a PWR_FLAG symbol from the power library on that net.",
    ],
  },
  no_connect_connected: {
    title: "No-connect flag is connected to a net",
    consequence: "The pin is wired even though its flag says it should be left open.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Remove the no-connect flag if the pin is used, or disconnect the wire.",
    ],
  },
  no_connect_dangling: {
    title: "No-connect flag is not on a pin",
    consequence: "The stray flag does nothing, so the pin it was meant for is still unconnected.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Attach the no-connect flag to the unused pin or label, or delete the stray flag.",
    ],
  },
  label_dangling: {
    title: "Label is not connected to anything",
    consequence: "A dangling label is usually harmless, but it can mark a missing wire or pin.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Connect the label to a wire or pin, or delete the unused label.",
    ],
  },
  isolated_pin_label: {
    title: "Label is connected to only one pin",
    consequence: "The label is not joining two pins, so it may not be needed.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Connect the label to the rest of the net, or delete it.",
    ],
  },
  single_global_label: {
    title: "Global label appears only once",
    consequence: "Ignored by default; the global label does not create a connection to another sheet.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Place the matching global label on the other sheet, or use a local label if the net is local.",
    ],
  },
  same_local_global_label: {
    title: "Local and global labels share a name",
    consequence: "On separate sheets the two labels do not connect, which can split a net unintentionally.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Rename one label or use the same label type on both sheets.",
    ],
  },
  same_local_global_power: {
    title: "Local and global power symbols share a name",
    consequence: "The two power symbols may behave differently across sheets despite sharing a name.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Rename one symbol or use the same power symbol type consistently.",
    ],
  },
  wire_dangling: {
    title: "Wire is not connected to anything",
    consequence: "A dangling wire is usually harmless, but it can mark a wire that was never connected.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Connect the wire to a pin or label, or delete it.",
    ],
  },
  bus_entry_needed: {
    title: "Bus entry is missing",
    consequence: "Wires may not connect cleanly to the bus in a schematic imported from EAGLE.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation to locate the wire.",
      "Place a bus entry between the net wire and the bus at that location.",
    ],
  },
  endpoint_off_grid: {
    title: "Pin or wire end off the connection grid",
    consequence: "The wire may not actually connect to the pin even if it looks attached.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Align the endpoint to the grid set in File → Schematic Setup → General → Formatting → Connection grid.",
    ],
  },
  four_way_junction: {
    title: "Four wires meet at one junction",
    consequence:
      "Ignored by default; a four-way crossing is ambiguous and may join signals that were meant to cross without connecting.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Split the crossing into two three-way junctions, or remove the junction dot where wires should cross without connecting.",
    ],
  },
  label_multiple_wires: {
    title: "Label connects to more than one wire",
    consequence: "KiCad cannot determine which wire the label names, so the net may split.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Move the label so its anchor touches only one wire.",
    ],
  },
  unconnected_wire_endpoint: {
    title: "Wire endpoint is not connected",
    consequence: "An open wire end is usually harmless, but it can mark a wire that was never finished.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Connect the endpoint to a pin, label, or another wire, or delete the stub.",
    ],
  },

  // ERC: conflicts
  duplicate_reference: {
    title: "Duplicate reference designators",
    consequence: "Two symbols share one reference, so BOM rows and PCB footprints cannot be matched uniquely.",
    steps: ["In Schematic Editor, choose Tools → Annotate Schematic… to give each symbol a unique reference."],
  },
  pin_to_pin: {
    title: "Pin connection is not allowed by the pin conflicts map",
    consequence: "Connecting these pin types can contend on one net, for example two outputs driving one signal.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation to see the pin types.",
      "Change the connection or review the matrix in File → Schematic Setup → Electrical Rules → Pin Conflicts Map.",
    ],
  },
  duplicate_pins: {
    title: "Symbol has duplicate pin numbers on different nets",
    consequence: "Pins with the same number must share a net, or the schematic and PCB symbol disagree.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Open the symbol in Symbol Editor and correct the duplicate pin numbers, or wire both pins to the same net.",
    ],
  },
  unit_value_mismatch: {
    title: "Units of one symbol have different values",
    consequence: "The units belong to one part, so conflicting values make the BOM ambiguous.",
    steps: ["In Schematic Editor, choose Tools → Bulk Edit Symbol Fields… and set the same Value on all units."],
  },
  different_unit_footprint: {
    title: "Symbol units have different footprints",
    consequence: "One part can end up with conflicting package assignments between its units.",
    steps: ["In Schematic Editor, open the Symbol Properties dialog and give every unit the same footprint."],
  },
  different_unit_net: {
    title: "Shared pin is on different nets in two units",
    consequence: "The same physical pin is assigned to two nets, so the PCB netlist will conflict.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation to see both nets.",
      "Connect the shared pin to the same net in every unit.",
    ],
  },
  duplicate_sheet_names: {
    title: "Two sheets share the same name",
    consequence: "Duplicate sheet names make hierarchical references ambiguous.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation to find the sheets.",
      "Open the Sheet Properties dialog and give each hierarchical sheet a unique name.",
    ],
  },
  hier_label_mismatch: {
    title: "Hierarchical label does not match sheet pin",
    consequence: "The parent and child sheets may not connect the signal that was intended.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation to find the unmatched label.",
      "Add the matching hierarchical label or sheet pin, or rename them to agree.",
    ],
  },
  multiple_net_names: {
    title: "More than one name on a net or bus",
    consequence: "KiCad picks one name as canonical, so the other name may not appear in the netlist as expected.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Remove or rename the extra label so the net has one name.",
    ],
  },
  bus_definition_conflict: {
    title: "Bus alias is defined differently across sheets",
    consequence: "The same bus name can refer to different signals on different sheets, so nets may not join as drawn.",
    steps: [
      "In Schematic Editor, open File → Schematic Setup → Project → Bus Alias Definitions and make the alias identical on all sheets.",
    ],
  },
  bus_to_bus_conflict: {
    title: "Connected buses share no bus members",
    consequence: "The graphically joined buses do not actually connect any signals.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Give both buses a common member or remove the bus-to-bus connection.",
    ],
  },
  bus_to_net_conflict: {
    title: "Invalid connection between a bus and a net",
    consequence: "The drawn bus-to-net link does not create an electrical connection.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Use a bus entry and a bus member label, or connect the wire to a single net instead of the bus.",
    ],
  },
  net_not_bus_member: {
    title: "Net connected to a bus is not a member",
    consequence:
      "The wire enters a bus entry but is not part of the bus definition, so it may not connect to the intended signal.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Add the net name to the bus definition or correct the bus entry connection.",
    ],
  },
  ground_pin_not_ground: {
    title: "Ground pin is not on a ground net",
    consequence: "A pin named GND is wired to a non-ground net, which is likely a misconnection.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation to see the pin.",
      "Connect the pin to a net whose name contains GND, or correct the symbol pin name.",
    ],
  },

  // ERC: miscellaneous
  stacked_pin_name: {
    title: "Pin name resembles a stacked pin but is invalid",
    consequence: "The pin may not be treated as a stacked pin, so schematic and PCB pin mapping can disagree.",
    steps: ["In Schematic Editor, open Symbol Editor and correct the pin name to valid stacked-pin syntax."],
  },
  field_name_whitespace: {
    title: "Field name has leading or trailing whitespace",
    consequence: "Usually harmless, but the hidden space can keep field names and BOM columns from matching.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Trim the whitespace in the symbol or sheet field name.",
    ],
  },
  unannotated: {
    title: "Symbol has no unique reference designator",
    consequence: "Unannotated symbols cannot be matched reliably to PCB footprints or the BOM.",
    steps: ["In Schematic Editor, choose Tools → Annotate Schematic… to assign unique references."],
  },
  undefined_netclass: {
    title: "Netclass assignment is not defined",
    consequence: "The assigned netclass does not exist, so its rules will not be applied to that net.",
    steps: [
      "In Schematic Editor, open File → Schematic Setup → Project → Net Classes and define the netclass, or remove the assignment from the label.",
    ],
  },
  simulation_model_issue: {
    title: "SPICE model has an issue",
    consequence: "Ignored by default; a broken model prevents simulation of that symbol but does not affect the board.",
    steps: [
      "In Schematic Editor, open Properties → Simulation Model… on the symbol and correct the model or pin mapping.",
    ],
  },
  similar_labels: {
    title: "Two labels differ only in letter case",
    consequence: "A case typo can split one net into two separate signals.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation to see both labels.",
      "Rename one label so the net names match exactly.",
    ],
  },
  similar_power: {
    title: "Two power pins differ only in letter case",
    consequence: "A case typo can split what should be one power net.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Correct the power symbol or pin name so both use the same spelling.",
    ],
  },
  similar_label_and_power: {
    title: "Power pin and label differ only in letter case",
    consequence: "A case typo can keep a label from joining its power net.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Match the label spelling to the power pin net name.",
    ],
  },
  lib_symbol_issues: {
    title: "Symbol is missing from an active library",
    consequence:
      "The symbol is embedded in the schematic, so the design itself still works, but library updates and comparisons are unavailable.",
    steps: [
      "In Schematic Editor, select Preferences → Manage Symbol Libraries… to enable the library.",
      "Use Tools → Update Symbols from Library… once the library is available.",
    ],
  },
  lib_symbol_mismatch: {
    title: "Symbol differs from the library copy",
    consequence: "The schematic may miss library corrections, or the library copy may differ from what was intended.",
    steps: [
      "In Schematic Editor, select Inspect → Compare Symbol With Library to review the differences.",
      "Choose Tools → Update Symbols from Library… if the library copy is correct.",
    ],
  },
  footprint_link_issues: {
    title: "Footprint library is not available",
    consequence:
      "KiCad on this computer cannot find the library or footprint the symbol names; a footprint that is already on the board stays usable, but it cannot be placed again or updated.",
    steps: [
      "In Schematic Editor, open Preferences → Manage Footprint Libraries… to add or enable the library that contains the footprint.",
      "If the footprint is still unavailable, choose Tools → Assign Footprints… and select another footprint from an enabled library.",
    ],
  },
  footprint_filter: {
    title: "Assigned footprint does not match symbol filters",
    consequence: "The assigned part may not fit the package or pinout the symbol expects.",
    steps: [
      "In Schematic Editor, choose Tools → Assign Footprints… and pick a footprint that matches the symbol filters.",
    ],
  },
  extra_units: {
    title: "Symbol has more units placed than defined",
    consequence: "Extra units do not correspond to the library symbol and will not match the PCB.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation.",
      "Delete the extra unit or update the symbol definition to include it.",
    ],
  },
  missing_unit: {
    title: "A unit of a multi-unit symbol is not placed",
    consequence: "Unplaced units have pins that will not be connected in the circuit.",
    steps: ["In Schematic Editor, place the missing unit, or remove the unused unit from the symbol definition."],
  },
  missing_input_pin: {
    title: "Input pins of an unplaced unit are missing",
    consequence: "Those input pins are absent from the schematic, so their connections are missing.",
    steps: [
      "In Schematic Editor, place the unit containing the input pins, or edit the symbol to remove the unused pins.",
    ],
  },
  missing_bidi_pin: {
    title: "Bidirectional pins of an unplaced unit are missing",
    consequence: "Those bidirectional pins are absent from the schematic and will not be connected.",
    steps: [
      "In Schematic Editor, place the unit containing the bidirectional pins, or edit the symbol to remove the unused pins.",
    ],
  },
  missing_power_pin: {
    title: "Power input pins of an unplaced unit are missing",
    consequence: "The unplaced power input pins will not be powered in the circuit.",
    steps: [
      "In Schematic Editor, place the unit containing the power input pins, or edit the symbol to remove the unused pins.",
    ],
  },
  "generic-warning": {
    title: "Custom ERC rule warning",
    consequence: "A condition defined by a project-specific ERC rule was met; the circuit impact depends on that rule.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation to read the message.",
    ],
  },
  "generic-error": {
    title: "Custom ERC rule error",
    consequence: "A condition defined by a project-specific ERC rule was met; the circuit impact depends on that rule.",
    steps: [
      "In Schematic Editor, select Inspect → Electrical Rules Checker and click the violation to read the message.",
    ],
  },
};

const helpByKey = new Map(Object.entries(kicadHelp));

const measureUnits = new Set(["mm", "mil", "mils", "in", "deg", "°"]);

function measureAt(words: readonly string[], index: number): string | undefined {
  if (index < 0) return undefined;
  const amount = words.at(index) ?? "";
  const unit = (words.at(index + 1) ?? "").replace(",", "");
  return /^\d[\d.,]*$/.test(amount) && measureUnits.has(unit.toLowerCase()) ? `${amount} ${unit}` : undefined;
}

function extractDistance(text: string): string | undefined {
  const words = text.split(/[\s();]+/);
  const actualAt = words.indexOf("actual");
  const limit = measureAt(words, actualAt - 2);
  const actual = actualAt < 0 ? undefined : measureAt(words, actualAt + 1);
  if (limit && actual) return `required ${limit}, actual ${actual}`;
  const requiredAt = words.findIndex((word) => word.toLowerCase() === "required");
  const required = requiredAt < 0 ? undefined : measureAt(words, requiredAt + 1);
  return required ? `required ${required}` : undefined;
}

function extractValues(message: string): string[] {
  const text = message.slice(0, 1000);
  const parts: string[] = [];
  const distance = extractDistance(text);
  if (distance) {
    parts.push(distance);
  }
  const twoNets = /\bnets?\s+'?([a-z0-9_.:/+-]+)'?\s+and\s+'?([a-z0-9_.:/+-]+)'?/i.exec(text);
  if (twoNets) {
    parts.push(`nets ${twoNets[1]} and ${twoNets[2]}`);
  } else {
    const oneNet = /\bnet\s+'([^']+)'/i.exec(text);
    if (oneNet) {
      parts.push(`net '${oneNet[1]}'`);
    }
  }
  const refFromLabel = /\b(?:Footprint|Symbol|Reference|Component)\s+([a-z]{1,3}\d+[a-z]?)\b/i.exec(text);
  const refFromPin = /\b([a-z]{1,3}\d+[a-z]?)(?:[:.]\d+|\s+(?:pad|pin)\b)/i.exec(text);
  const reference = refFromLabel?.[1] ?? refFromPin?.[1];
  if (reference) {
    parts.push(`reference ${reference}`);
  }
  return parts;
}

/** Explains a KiCad DRC/ERC finding in plain language, or returns nothing for unknown keys. */
export function explainKicadFinding(ruleKey: string | undefined, message: string): FixSuggestion | undefined {
  const help = ruleKey === undefined ? undefined : helpByKey.get(ruleKey);
  if (help === undefined) {
    return undefined;
  }
  const values = extractValues(message);
  const heading = values.length > 0 ? `${help.title} (${values.join(", ")})` : help.title;
  return {
    description: `${heading}. ${help.consequence}`,
    steps: [...help.steps],
    automated: false,
  };
}
