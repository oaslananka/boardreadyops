import { TryBoard } from "../../components/try-board.js";
import { AppShell } from "../../components/ui.js";
import { ViewerNav } from "../../components/viewer-nav.js";
import { findViewableRepository } from "../../lib/board-check/repository.js";
import { publicRepository } from "../../lib/public-check/repository.js";

export const metadata = {
  title: "Check your KiCad board in the browser",
  description:
    "Drop a KiCad project and get a report of what to fix before ordering, with the board drawn. No account.",
};

export const dynamic = "force-dynamic";

type Props = Readonly<{ searchParams: Promise<{ repository?: string | string[]; github?: string | string[] }> }>;

/** A connected repository the person may see (`?repository=`), or any public one (`?github=owner/name`). */
async function repositoryToCheck(wanted: Awaited<Props["searchParams"]>) {
  if (typeof wanted.repository === "string") {
    const found = await findViewableRepository(wanted.repository);
    const id = found ? encodeURIComponent(found.id) : "";
    return found ? { fullName: found.fullName, checkPath: `/api/v1/repositories/${id}/check` } : undefined;
  }
  const open = typeof wanted.github === "string" ? publicRepository(wanted.github) : undefined;
  return open
    ? { fullName: open.fullName, checkPath: `/api/try/github?repo=${encodeURIComponent(open.fullName)}` }
    : undefined;
}

export default async function TryPage({ searchParams }: Props) {
  const repository = await repositoryToCheck(await searchParams);

  return (
    <AppShell viewerNav={<ViewerNav />} breadcrumbs={[{ href: "/", label: "Home" }, { label: "Check a board" }]}>
      <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-6 py-8" id="main-content">
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold text-foreground">Check your board in the browser</h1>
          <p className="max-w-2xl text-muted-foreground">
            In about a minute you see what to fix before you order, where it is on the board, and you get the order
            package when the board is ready. No account and no installation.
          </p>
        </header>
        <TryBoard {...(repository ? { repository } : {})} />
      </main>
    </AppShell>
  );
}
