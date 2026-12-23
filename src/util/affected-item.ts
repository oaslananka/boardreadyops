/**
 * One object named by a tool diagnostic, with only fields the tool actually reported.
 */
export interface FindingAffectedItem {
  uuid?: string | undefined;
  kind?: string | undefined;
  reference?: string | undefined;
  pad?: string | undefined;
  net?: string | undefined;
  layer?: string | undefined;
  layers?: string[] | undefined;
  /** Millimetres. */
  x?: number | undefined;
  /** Millimetres. */
  y?: number | undefined;
}
