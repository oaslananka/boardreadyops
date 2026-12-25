import type { RunResult } from "../core/result.js";
import { type Locale, t } from "../i18n/t.js";

/** What a run with the first-run checks says about them. Only a project without settings has "no file". */
export function firstRunNotice(result: RunResult, locale: Locale = "en"): string | undefined {
  if (result.ruleProfile?.id !== "first-run") return undefined;
  return result.ruleProfile.name === "First-run default"
    ? t("report.ruleProfile.firstRunNotice", {}, locale)
    : t("report.ruleProfile.firstRunChosenNotice", {}, locale);
}
