export interface Acceptance {
  rule: string;
  fingerprint: string;
  owner: string;
  reason: string;
  /** The project has no settings file yet, so the lines make one. */
  newFile: boolean;
}

/** The settings that accept one finding. */
export function waiverLines({ rule, fingerprint, owner, reason, newFile }: Acceptance): string {
  // A JSON string is also a quoted YAML string, so nothing that somebody types can break the file.
  const fields = Object.entries({ rule, fingerprint, owner: owner.trim(), reason: reason.trim() });
  const entry = fields.map(
    ([name, value], index) => `${index === 0 ? "  - " : "    "}${name}: ${JSON.stringify(value)}`,
  );
  // Without this line a new settings file also switches on the strict checks.
  const head = newFile ? ["version: 1", "ruleProfile: first-run"] : [];
  return `${[...head, "waivers:", ...entry].join("\n")}\n`;
}
