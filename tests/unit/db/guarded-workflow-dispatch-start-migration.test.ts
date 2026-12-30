import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migrationPath = join(process.cwd(), "packages/db/migrations/0133_guarded_workflow_dispatch_start.sql");

describe("guarded workflow dispatch start migration", () => {
  it("locks the leased outbox and exact versioned run/attempt before the delivery marker", async () => {
    const sql = await readFile(migrationPath, "utf8");

    expect(sql).toContain("create or replace function boardreadyops_mark_control_plane_outbox_delivery_started");
    expect(sql).toContain("security invoker");
    expect(sql).toContain("v_effect.lease_expires_at <= p_now");
    expect(sql).toContain("v_effect.delivery_started_at is not null");
    expect(sql).toContain("where id = v_effect.execution_attempt_id");
    expect(sql).toContain("and run_id = v_run.id");
    expect(sql).toContain("v_run.version is distinct from v_effect.expected_run_version");
    expect(sql).toContain("v_attempt.version is distinct from v_effect.expected_attempt_version");
    expect(sql.indexOf("v_run.version is distinct from")).toBeLessThan(sql.indexOf("set delivery_started_at"));
  });

  it("only retires never-started superseded transport without updating the readiness or attempt verdict", async () => {
    const sql = await readFile(migrationPath, "utf8");

    expect(sql).toContain("v_run.status = 'superseded'");
    expect(sql).toContain("v_attempt.status = 'superseded'");
    expect(sql).toContain("v_run.execution_attempt_id = v_attempt.id");
    expect(sql).toContain("v_run.version > v_effect.expected_run_version");
    expect(sql).toContain("v_attempt.version > v_effect.expected_attempt_version");
    expect(sql).toContain("and delivery_started_at is null");
    expect(sql).toContain("'disposition', 'skipped_superseded_before_dispatch'");
    expect(sql).toContain("'deliveryAttempted', false");
    expect(sql).not.toMatch(/update\s+release_runs/iu);
    expect(sql).not.toMatch(/update\s+release_run_attempts/iu);
  });
});
