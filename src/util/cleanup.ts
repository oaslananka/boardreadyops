/** Runs the work, then the clean-up in every case, and passes on the result or the error of the work. */
export async function withCleanup<T>(work: () => Promise<T>, cleanup: () => Promise<unknown>): Promise<T> {
  const [outcome] = await Promise.allSettled([work()]);
  await cleanup();
  if (outcome.status === "rejected") throw outcome.reason;
  return outcome.value;
}
