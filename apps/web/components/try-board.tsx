"use client";

import { useEffect, useId, useState } from "react";
import {
  type CheckAnswer,
  compressedProject,
  type Picked,
  pickedFrom,
  pickedFromDrop,
  projectFiles,
  requestCheck,
} from "../lib/board-check/client.js";
import { hasDesign } from "../lib/board-check/project-files.js";
import { Button } from "./ui/button.js";
import { NativeSelect } from "./ui/native-select.js";

/** A repository to check instead of an upload: its name and the address that starts the check. */
export type TryBoardRepository = Readonly<{ fullName: string; checkPath: string }>;

type State = { step: "ready"; problem?: string } | { step: "working" } | { step: "done"; answer: CheckAnswer };

function save(name: string, data: Blob): void {
  const address = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  link.click();
  URL.revokeObjectURL(address);
}

function Elapsed() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setSeconds((value) => value + 1);
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return <span className="tabular-nums">{seconds} s</span>;
}

/** The exit codes of `boardreadyops order`, in the words of this page. */
export function noOrderReason(code: string | undefined): string {
  if (code === "1") return "No order package yet: the report shows what to fix, or which checks could not run.";
  if (code === "2") {
    return "No order package: it needs exactly one KiCad project with a board and a schematic. Upload the files of one project only.";
  }
  return "No order package: the files for the manufacturer could not be exported.";
}

/** Drop a project, or name a repository, and read the report on the same page. */
export function TryBoard({ repository }: Readonly<{ repository?: TryBoardRepository }>) {
  const [state, setState] = useState<State>({ step: "ready" });
  const [manufacturer, setManufacturer] = useState("jlcpcb");
  const [over, setOver] = useState(false);
  const id = useId();

  async function run(check: () => Promise<CheckAnswer>) {
    setState({ step: "working" });
    try {
      setState({ step: "done", answer: await check() });
    } catch (error) {
      setState({ step: "ready", problem: error instanceof Error ? error.message : "The board could not be checked." });
    }
  }

  function checkPicked(picked: () => Promise<Picked[]> | Picked[]) {
    const chosen = picked();
    void run(async () => {
      const files = await projectFiles(await chosen);
      if (!hasDesign(files)) throw new Error("There is no KiCad board or schematic in these files.");
      return requestCheck(`/api/try?for=${manufacturer}`, await compressedProject(files));
    });
  }

  if (state.step === "working") {
    return (
      <output className="block rounded-xl border border-border bg-card p-10 text-center">
        <span className="block text-lg font-semibold text-foreground">Checking your board…</span>
        <span className="mt-2 block text-sm text-muted-foreground">
          KiCad is drawing it and running the checks. This takes up to a minute. <Elapsed />
        </span>
      </output>
    );
  }

  if (state.step === "done") {
    const { report, order } = state.answer;
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {order ? (
            <Button
              onClick={() => {
                save(order.name, order);
              }}
            >
              Download the order package
            </Button>
          ) : null}
          <Button
            variant="secondary"
            onClick={() => {
              save("board-report.html", new Blob([report], { type: "text/html" }));
            }}
          >
            Save the report
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setState({ step: "ready" });
            }}
          >
            Check another board
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          {order
            ? "Nothing blocks an order. Look at the manufacturer's preview before you pay."
            : noOrderReason(state.answer.orderCode)}
        </p>
        {/* A large report takes a moment to draw; the words behind it are covered once it has. */}
        <div className="relative">
          <p className="absolute inset-x-0 top-16 text-center text-sm text-muted-foreground">Opening the report…</p>
          <iframe
            title="Board report"
            srcDoc={report}
            sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
            className="relative h-[85vh] w-full rounded-xl border border-border bg-transparent"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {state.problem ? (
        <p role="alert" className="rounded-md border border-destructive/50 px-4 py-3 text-sm text-foreground">
          {state.problem}
        </p>
      ) : null}
      {repository ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center">
          <p className="text-lg font-semibold text-foreground">{repository.fullName}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            The default branch is read once and checked. Nothing is written to the repository.
          </p>
          <Button
            className="mt-4"
            size="lg"
            onClick={() => {
              const join = repository.checkPath.includes("?") ? "&" : "?";
              void run(() => requestCheck(`${repository.checkPath}${join}for=${manufacturer}`));
            }}
          >
            Check this repository now
          </Button>
        </div>
      ) : (
        <section
          aria-label="Your KiCad project"
          className={`rounded-xl border-2 border-dashed p-10 text-center ${over ? "border-primary bg-muted" : "border-border bg-card"}`}
          onDragOver={(event) => {
            event.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => {
            setOver(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setOver(false);
            const data = event.dataTransfer;
            checkPicked(() => pickedFromDrop(data));
          }}
        >
          <p className="text-lg font-semibold text-foreground">Drop a ZIP or your project folder here</p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <label className="cursor-pointer rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
              <span>Choose a ZIP file</span>
              <input
                type="file"
                accept=".zip,.kicad_pcb,.kicad_sch,.kicad_pro"
                multiple
                className="sr-only"
                onChange={(event) => {
                  const picked = pickedFrom(event.target.files ?? []);
                  event.target.value = "";
                  if (picked.length > 0) checkPicked(() => picked);
                }}
              />
            </label>
            <label className="cursor-pointer rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
              <span>Choose a folder</span>
              <input
                type="file"
                multiple
                className="sr-only"
                {...{ webkitdirectory: "" }}
                onChange={(event) => {
                  const picked = pickedFrom(event.target.files ?? []);
                  event.target.value = "";
                  if (picked.length > 0) checkPicked(() => picked);
                }}
              />
            </label>
          </div>
        </section>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <p className="max-w-xl">
          {repository
            ? "The files are checked on a machine of their own with no network, which is removed afterwards."
            : "Only the KiCad files, the BoardReadyOps settings and the BOM they name are sent. They are checked on a machine of their own with no network, which is removed afterwards. Nothing is stored."}
        </p>
        <label htmlFor={id} className="flex items-center gap-2">
          Order package for
          <NativeSelect
            id={id}
            value={manufacturer}
            onChange={(event) => {
              setManufacturer(event.target.value);
            }}
          >
            <option value="jlcpcb">JLCPCB</option>
            <option value="pcbway">PCBWay</option>
            <option value="generic">Another manufacturer</option>
          </NativeSelect>
        </label>
      </div>
    </div>
  );
}
