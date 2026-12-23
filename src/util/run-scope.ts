import { AsyncLocalStorage } from "node:async_hooks";

type StepListener = (step: string, milliseconds: number) => void;

interface ScopeState {
  results: Map<string, Promise<unknown>>;
  onStep: StepListener;
}

/** The work of one run. Results kept by `oncePerRun` are shared inside it and forgotten afterwards. */
export interface RunScope {
  run<T>(work: () => Promise<T>): Promise<T>;
}

const scopes = new AsyncLocalStorage<ScopeState>();

export function createRunScope(onStep: StepListener): RunScope {
  const state: ScopeState = { results: new Map(), onStep };
  return { run: (work) => scopes.run(state, work) };
}

/** Goes on in the scope of the caller, or opens one when there is none. */
export function continueRunScope<T>(work: () => Promise<T>, onStep: StepListener): Promise<T> {
  return scopes.getStore() ? work() : createRunScope(onStep).run(work);
}

/** Does work with the same key once in a run. Everybody gets the same result, so nobody may change it. */
export function oncePerRun<T>(key: string, work: () => Promise<T>): Promise<T> {
  const scope = scopes.getStore();
  if (!scope) return work();
  const known = scope.results.get(key) as Promise<T> | undefined;
  if (known) return known;
  const result = timed(key, work);
  scope.results.set(key, result);
  return result;
}

/** Reports how long a step of the run took. */
export async function timed<T>(step: string, work: () => Promise<T>): Promise<T> {
  const scope = scopes.getStore();
  const startedAt = performance.now();
  const result = await work();
  scope?.onStep(step, Math.round(performance.now() - startedAt));
  return result;
}
