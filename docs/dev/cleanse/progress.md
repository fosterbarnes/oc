# Cleanse progress

Branch `oc-cleanse`, created from `main` at `0a56681` with the earlier session's uncommitted changes (v0.2.423 launcher database fix) carried along; they are committed with Phase 1.

| Phase | State | Commit |
| --- | --- | --- |
| 1. Audit what reaches the model and drives a turn | done | 7e29db2 |
| 2. Triage every feature | done | 760e560 |
| 3. Execute | done | 71184aa |
| 4. Upstream catch-up | done | 6858de8 |
| Finish (docs, version, build notes, report, suite, build) | done | (Finish commit, see `git log main..oc-cleanse`) |

Output: `report.md` (start here), `audit.md` (A1-A34, turn flows, personal names), `triage.md`, `captures/` (before, `.phase3`, `.after`), `proposedConfig.md`, `verification.md` (V1-V32). No rule-file changes were needed, so there is no `proposedRules.md`.

Open items for the owner are in `report.md` "Decisions for you to review" and "Not verified". Wiki edits are uncommitted in `..\oc.wiki` (Agents-and-Skills, Claude-Agent, Claude-Code, FAQ, Keybinds, Sessions).

## Notes for a resumed session

- Read `C:\Users\Foster\Documents\GitHub\plans\oc\cleansePrompt.md` in full, then this file. All phases are done; nothing is left to run.
- The probes in `src/packages/opencode/test/tmp/verify/` were deleted at the end. If you recreate any, delete them before running the full suite: the opencode unit suite runs `test/tmp` too.
