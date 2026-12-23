# Pipeline

Discovery produces project contexts for every KiCad project under the workspace root unless an explicit project filter is present. The pipeline applies matching project-local config overrides and runs the rules of every project through one bounded worker pool before combining normalized findings. Report emitters transform the same result object into JSON, SARIF, Markdown, annotations, or JUnit.

## Speed and order

- At most four rules run at the same time, never more than there are processors or than `--concurrency` allows. The checks that start KiCad begin first. Findings, unchecked rules and coverage keep the order of the rule list, whatever finishes first.
- Within one run, `kicad-cli` is looked up once and each board and schematic is parsed once (`src/util/run-scope.ts`). Rules share these results and must not change them. Nothing is kept for the next run.
- KiCad loads every library of the global tables at each start, although a check looks only at the libraries that the design names. DRC and ERC therefore run with a temporary copy of the user's KiCad settings whose global tables hold only these libraries (`src/kicad/used-libraries.ts`). The project's own tables stay as they are. If a table, a sheet or a name cannot be resolved with certainty, KiCad runs with the usual settings.
- When a run is cancelled, or a rule makes it impossible to go on, the KiCad processes of all other rules are ended.

`--verbose` logs how long each rule and each step took (`pipeline.rule.finish` and `pipeline.step`).
