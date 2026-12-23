import type { Plugin as EsbuildPlugin } from "esbuild";
import type { Plugin as VitePlugin } from "vitest/config";

export const REPORT_PAGE_MODULE: string;
export function reportPageEsbuildPlugin(): EsbuildPlugin;
export function reportPageVitePlugin(): VitePlugin;
