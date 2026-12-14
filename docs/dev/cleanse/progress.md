# Cleanse progress

Branch `oc-cleanse`, created from `main` at `0a56681` with the earlier session's uncommitted changes (v0.2.423 launcher database fix) carried along; they are committed with Phase 1.

| Phase | State | Commit |
| --- | --- | --- |
| 1. Audit what reaches the model and drives a turn | done | 7e29db2 |
| 2. Triage every feature | done | 760e560 |
| 3. Execute | done | 71184aa |
| 4. Upstream catch-up | done | (Phase 4 commit, see `git log main..oc-cleanse`) |
| Finish (docs, version, build notes, report, suite, build) | in progress | |

Phase 1 output: `audit.md` (A1-A34, turn flows, personal names), `captures/`, `proposedConfig.md`, `verification.md`.

## Notes for a resumed session

- Read `C:\Users\Foster\Documents\GitHub\plans\oc\cleansePrompt.md` in full, then this file.
- Probes (gitignored) in `src/packages/opencode/test/tmp/verify/`: `capture.test.ts` (re-run at the end with `CAPTURE_TAG=after`), `turnRules.test.ts` (A16/A17), `flows.test.ts` (A34 and flows), `askUserQuestion.test.ts`. Delete the folder at the end.
- After any capture run, scrub the owner's profile path: replace `C:\Users\Foster` (any slash form) with `C:\Users\<user>`, `oc-cli-<6 chars>` with `oc-cli-XXXXXX`, and `C--Users-Foster-` with `C--Users-user-` in `docs/dev/cleanse/captures/*`.
- Phase 3 fix list from Phase 1: A1, A2, A3, A8, A9, A10, A11, A12, A13, A14, A16, A17, A34 (see `audit.md`).
