"use client";

import { ActionForm } from "../../components/ui/action-form.js";
import { Button } from "../../components/ui/button.js";
import { blockUserAction, unblockUserAction } from "./actions.js";

export function UserBlockControls({
  githubUserId,
  login,
  blocked,
}: Readonly<{ githubUserId: number; login: string; blocked: boolean }>) {
  if (blocked) {
    return (
      <ActionForm action={unblockUserAction}>
        {({ pending }) => (
          <>
            <input type="hidden" name="githubUserId" value={githubUserId} />
            <Button type="submit" variant="outline" size="sm" disabled={pending} aria-label={`Unblock ${login}`}>
              Unblock
            </Button>
          </>
        )}
      </ActionForm>
    );
  }
  return (
    <details className="text-left">
      <summary className="cursor-pointer text-sm text-muted-foreground" aria-label={`Block ${login}`}>
        Block…
      </summary>
      <ActionForm action={blockUserAction} className="mt-2 flex flex-col gap-2">
        {({ pending }) => (
          <>
            <input type="hidden" name="githubUserId" value={githubUserId} />
            <label className="text-meta text-muted-foreground" htmlFor={`reason-${githubUserId}`}>
              Reason (only you see it)
            </label>
            <input
              id={`reason-${githubUserId}`}
              name="reason"
              maxLength={500}
              className="h-9 rounded-md border border-border bg-background px-2 text-sm"
            />
            <p className="text-meta text-muted-foreground">
              Ends their sessions, stops sign-in and revokes their API tokens.
            </p>
            <Button type="submit" variant="destructive" size="sm" disabled={pending}>
              Block {login}
            </Button>
          </>
        )}
      </ActionForm>
    </details>
  );
}
