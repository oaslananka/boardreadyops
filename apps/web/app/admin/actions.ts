"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok } from "../../lib/action-result.js";
import { isPlatformAdmin, platformAdminIds, withPlatformStore } from "../../lib/platform-admin.js";
import { defineAction } from "../../lib/server-action.js";

const userSchema = z.object({
  githubUserId: z.coerce.number().int().positive(),
  reason: z.string().trim().max(500).optional(),
});

export const blockUserAction = defineAction(userSchema, async (input, { session }) => {
  if (!isPlatformAdmin(session)) return fail("Only the operator of this site can do that.");
  if (platformAdminIds().has(input.githubUserId)) return fail("An operator cannot be blocked.");
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return fail("This deployment has no database configured.");
  const found = await withPlatformStore(connectionString, (store) =>
    store.block(input.githubUserId, input.reason ?? ""),
  );
  revalidatePath("/admin");
  return found ? ok({}, "Blocked. Open sessions end now and their API tokens are revoked.") : fail("Unknown user.");
});

export const unblockUserAction = defineAction(userSchema, async (input, { session }) => {
  if (!isPlatformAdmin(session)) return fail("Only the operator of this site can do that.");
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return fail("This deployment has no database configured.");
  const found = await withPlatformStore(connectionString, (store) => store.unblock(input.githubUserId));
  revalidatePath("/admin");
  return found ? ok({}, "Unblocked. Revoked API tokens stay revoked.") : fail("Unknown user.");
});
