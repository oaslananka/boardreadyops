import { TryBoard } from "../../components/try-board.js";
import { AppShell } from "../../components/ui.js";
import { ViewerNav } from "../../components/viewer-nav.js";
import { findViewableRepository } from "../../lib/board-check/repository.js";

export const metadata = {
  title: "Check your KiCad board in the browser",
  description:
    "Drop a KiCad project and get a report of what to fix before ordering, with the board drawn. No account.",
};

export const dynamic = "force-dynamic";

type Props = Readonly<{ searchParams: Promise<{ repository?: string | string[] }> }>;

export default async function TryPage({ searchParams }: Props) {
  const { repository: wanted } = await searchParams;
  const repository = typeof wanted === "string" ? await findViewableRepository(wanted) : undefined;

  return (
    <AppShell viewerNav={<ViewerNav />} breadcrumbs={[{ href: "/", label: "Home" }, { label: "Check a board" }]}>
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 py-8" id="main-content">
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
