"use client";

import { useState } from "react";
import type { DemoFinding } from "../../lib/demo-data.js";
import {
  buildReviewerPrompt,
  canPrepareReviewerPrompt,
  parseReviewerSuggestion,
  type ReviewerSuggestionResult,
} from "../../lib/reviewer-assist.js";
import { Button } from "../ui/button.js";

/** No provider connection, network request, persistence, or decision callback. */
export function ReviewerAssistPanel({ finding }: Readonly<{ finding: DemoFinding }>) {
  const [request, setRequest] = useState<{ id: string; prompt: string } | null>(null);
  const [response, setResponse] = useState("");
  const [result, setResult] = useState<ReviewerSuggestionResult | null>(null);
  const [notice, setNotice] = useState("");
  if (!canPrepareReviewerPrompt(finding))
    return (
      <p className="mt-3 text-xs text-muted-foreground">AI explanation is unavailable for non-catalogue findings.</p>
    );

  function prepare() {
    setResponse("");
    setResult(null);
    setNotice("");
    setRequest(null);
    try {
      const id = globalThis.crypto.randomUUID();
      const prompt = buildReviewerPrompt(finding, id);
      if (prompt) setRequest({ id, prompt });
      else setNotice("Cannot prepare a safe prompt for this finding.");
    } catch {
      setNotice("Cannot prepare a safe request in this browser.");
    }
  }

  async function copyPrompt() {
    if (!request) return;
    try {
      await globalThis.navigator.clipboard.writeText(request.prompt);
      setNotice("Prompt copied. Paste it into an AI tool you are allowed to use.");
    } catch {
      setNotice("Copy manually from the prompt field below.");
    }
  }

  return (
    <section
      className="mt-3 flex min-w-0 flex-col gap-3 rounded-md border border-border p-3"
      aria-label="Optional AI explanation"
    >
      <h3 className="text-sm font-semibold text-foreground">Ask your own AI for an explanation</h3>
      <p className="text-sm text-muted-foreground">
        Only public rule details and the recorded severity are included. The rule and severity may reveal a design
        issue. Check the prompt and your organization's sharing policy before copying it to your AI tool. No repository
        name, source, diagnostic message, component, comments or approval data is included. BoardReadyOps does not send
        anything automatically.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={prepare}>
          {request ? "Start new AI request" : "Prepare AI prompt"}
        </Button>
        {request ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              void copyPrompt();
            }}
          >
            Copy prompt
          </Button>
        ) : null}
      </div>
      {notice ? (
        <p className="text-sm text-muted-foreground" role="status">
          {notice}
        </p>
      ) : null}
      {request ? (
        <>
          <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
            1. Copy this prompt to your AI tool
            <textarea
              aria-label="AI prompt to copy"
              className="min-w-0 rounded-sm border border-border bg-background p-2 text-sm font-normal"
              rows={5}
              readOnly
              value={request.prompt}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
            2. Paste its JSON response here
            <textarea
              aria-label="Paste AI response JSON"
              className="min-w-0 rounded-sm border border-border bg-background p-2 text-sm font-normal"
              rows={5}
              value={response}
              onChange={(event) => {
                setResponse(event.currentTarget.value.slice(0, 8193));
                setResult(null);
              }}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={!response.trim()}
              onClick={() => setResult(parseReviewerSuggestion(response, request.id))}
            >
              Check AI response
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setRequest(null);
                setResponse("");
                setResult(null);
                setNotice("");
              }}
            >
              Clear AI request
            </Button>
          </div>
          {result?.status === "invalid" ? (
            <p role="status" className="text-sm text-danger">
              Response does not match this request or has an invalid format. Use the exact requested JSON fields.
              Nothing was applied.
            </p>
          ) : null}
          {result?.status === "insufficient" ? (
            <p role="status" className="text-sm text-muted-foreground">
              The AI reports insufficient confidence or support. Inspect the original evidence yourself; no suggestion
              was applied.
            </p>
          ) : null}
          {result?.status === "suggestion" ? (
            <div className="flex min-w-0 flex-col gap-2 rounded-md border border-border p-3" role="status">
              <h4 className="text-sm font-semibold">Unverified AI suggestion</h4>
              <p className="text-xs text-muted-foreground">
                For this recorded finding: <code className="break-all">{finding.fingerprint}</code>. The AI has not
                inspected your board. Verify all claims using the original evidence. No change to severity, disposition,
                waivers or release gates. Write and approve your own justification separately.
              </p>
              <dl className="flex min-w-0 flex-col gap-2 text-sm">
                <div>
                  <dt className="font-medium">Explanation</dt>
                  <dd className="break-words">{result.suggestion.explanation}</dd>
                </div>
                <div>
                  <dt className="font-medium">Possible risk</dt>
                  <dd className="break-words">{result.suggestion.risk}</dd>
                </div>
                <div>
                  <dt className="font-medium">Suggested verification</dt>
                  <dd className="break-words">{result.suggestion.nextStep}</dd>
                </div>
                <div>
                  <dt className="font-medium">Draft review question</dt>
                  <dd className="break-words">{result.suggestion.reviewNote}</dd>
                </div>
              </dl>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
