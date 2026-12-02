import { CopyButton } from "../copy-button.js";
import { Panel } from "../ui.js";

const exampleCommand = "boardreadyops review verify . --ledger ./evidence-ledger.json --artifacts .";

/** A recorded revision digest is not a downloadable or independently verified evidence pack. */
export function OfflineReviewVerification() {
  return (
    <Panel
      title="Verify a local review ledger"
      description="Requires a separately obtained, trusted local evidence ledger and its referenced files."
    >
      <div className="flex flex-col gap-3 text-sm">
        <p className="text-foreground">
          This screen does not supply a complete local verification bundle. A recorded digest or artifact listing alone
          cannot verify the files.
        </p>
        <p className="text-muted-foreground">
          If you already have a compatible, trusted <code>evidence-ledger.json</code> and its artifacts, run this
          example from that bundle directory. Add <code>--digest</code> with an independently trusted expected composite
          digest for that same ledger to check the expected value.
        </p>
        <div className="rounded-md bg-muted p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs uppercase text-muted-foreground">
            <span>Local example</span>
            <CopyButton value={exampleCommand} label="Copy example command" />
          </div>
          <pre className="mt-2 whitespace-pre-wrap break-words text-sm">
            <code>{exampleCommand}</code>
          </pre>
        </div>
        <p className="text-muted-foreground">
          This checks the ledger digest and listed file hashes. It does not verify signer identity, prove the Git source
          revision, establish that manufacturing outputs are complete, or authorize fabrication. Signed release bundles
          use a separate release verification workflow.
        </p>
      </div>
    </Panel>
  );
}
