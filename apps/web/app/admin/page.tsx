import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell, Panel, StatusBadge } from "../../components/ui.js";
import { ViewerNav } from "../../components/viewer-nav.js";
import { isPlatformAdmin, platformAdminIds, withPlatformStore } from "../../lib/platform-admin.js";
import { viewerAuthorization } from "../../lib/viewer-authorization.js";
import { UserBlockControls } from "./user-block-controls.js";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

/** For the operator of this deployment only; everyone else gets the ordinary "not found" page. */
export default async function AdminPage() {
  const { session } = await viewerAuthorization();
  if (!isPlatformAdmin(session)) notFound();
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) notFound();

  const { totals, people, accounts, runs } = await withPlatformStore(connectionString, async (store) => ({
    totals: await store.totals(),
    // The sign-in records have their own migration; the rest of the page does not wait for it.
    people: await Promise.all([store.userTotals(), store.users()]).catch(untilMigrated),
    accounts: await store.accounts(),
    runs: await store.recentRuns(),
  }));
  const [userTotals, users = []] = people ?? [];
  const operators = platformAdminIds();

  const summary: readonly [string, number | string, string?][] = [
    [
      "Signed-in users",
      userTotals?.users ?? "–",
      userTotals ? `${userTotals.usersActive30Days} in the last 30 days` : "",
    ],
    ["Accounts with the app", totals.accounts],
    ["Repositories", totals.repositories],
    ["Checks run", totals.runs, `${totals.runs30Days} in the last 30 days`],
    ["Blocked users", userTotals?.blockedUsers ?? "–"],
  ];

  return (
    <AppShell viewerNav={<ViewerNav />} breadcrumbs={[{ label: "Home", href: "/dashboard" }, { label: "Admin" }]}>
      <main id="main-content" className="mx-auto flex w-full max-w-[1600px] flex-col gap-5 px-6 py-6">
        <header>
          <h1 className="text-2xl font-bold">Admin</h1>
          <p className="text-sm text-muted-foreground">Who uses this site and what they ran. Only you see this page.</p>
        </header>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-lg border border-border bg-card p-5 md:grid-cols-5">
          {summary.map(([label, value, note]) => (
            <div key={label}>
              <dt className="text-meta text-muted-foreground">{label}</dt>
              <dd className="text-2xl font-bold tabular-nums">{value}</dd>
              {note ? <dd className="text-meta text-muted-foreground">{note}</dd> : null}
            </div>
          ))}
        </dl>

        <Panel
          title="Users"
          description="Recorded from each sign-in since this page was added. Accounts that installed the app before that are listed below."
        >
          <Table
            label="Users"
            head={["User", "Last sign-in", "First sign-in", "Sign-ins", "Installations", "Access"]}
            empty={
              people
                ? "Nobody has signed in since this page was added."
                : "Sign-in records start once database migration 0132_platform_users is applied."
            }
            rows={users.map((user) => ({
              key: String(user.githubUserId),
              cells: [
                <a key="user" className="font-medium underline" href={`https://github.com/${user.login}`}>
                  {user.login}
                </a>,
                day(user.lastSeenAt),
                day(user.firstSeenAt),
                user.signInCount,
                user.installations,
                operators.has(user.githubUserId) ? (
                  <span key="access" className="text-meta text-muted-foreground">
                    Operator
                  </span>
                ) : (
                  <div key="access" className="flex flex-col items-start gap-1">
                    {user.blockedAt ? (
                      <StatusBadge
                        value="blocked"
                        label={user.blockedReason ? `Blocked: ${user.blockedReason}` : "Blocked"}
                      />
                    ) : null}
                    <UserBlockControls
                      githubUserId={user.githubUserId}
                      login={user.login}
                      blocked={Boolean(user.blockedAt)}
                    />
                  </div>
                ),
              ],
            }))}
          />
        </Panel>

        <Panel title="Accounts with the GitHub App">
          <Table
            label="Accounts"
            head={["Account", "Type", "Repositories", "Checks", "Last check", "Installed"]}
            empty="No account has installed the app yet."
            rows={accounts.map((account) => ({
              key: account.login,
              cells: [
                account.suspended ? `${account.login} (suspended)` : account.login,
                account.type,
                account.repositories,
                account.runs,
                account.lastRunAt ? day(account.lastRunAt) : "never",
                day(account.installedAt),
              ],
            }))}
          />
        </Panel>

        <Panel title="Latest checks">
          <Table
            label="Latest checks"
            head={["Repository", "Result", "Started"]}
            empty="No check has run yet."
            rows={runs.map((run) => ({
              key: run.id,
              cells: [
                <a key="run" className="underline" href={`/runs/${run.id}`}>
                  {run.repository}
                </a>,
                <StatusBadge
                  key="result"
                  value={
                    run.status === "completed" && !run.resultRecorded
                      ? "readiness_not_verified"
                      : (run.decision ?? run.status)
                  }
                />,
                day(run.startedAt),
              ],
            }))}
          />
        </Panel>
      </main>
    </AppShell>
  );
}

function untilMigrated(error: unknown): undefined {
  if ((error as { code?: unknown }).code === "42P01") return undefined;
  throw error;
}

function day(value: string): string {
  return `${value.slice(0, 16).replace("T", " ")} UTC`;
}

function Table({
  label,
  head,
  rows,
  empty,
}: Readonly<{
  label: string;
  head: readonly string[];
  rows: readonly { key: string; cells: readonly ReactNode[] }[];
  empty: string;
}>) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <section className="overflow-x-auto" aria-label={label}>
      <table className="w-full min-w-[36rem] text-left text-sm">
        <thead>
          <tr className="border-b border-border text-meta text-muted-foreground">
            {head.map((title) => (
              <th key={title} scope="col" className="px-2 py-2 font-medium">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-b border-border/60 align-top">
              {row.cells.map((cell, index) => (
                <td key={head.at(index)} className="px-2 py-2">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
