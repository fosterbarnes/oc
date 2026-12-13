# Verification log

One entry per check. Probes live in `src/packages/opencode/test/tmp/verify/` (gitignored, deleted at the end of the run). Commands run from `src/packages/opencode` unless noted.

| # | Change or check | Command | Result | Status |
| --- | --- | --- | --- | --- |
| V1 | Phase 1 captures (all harnesses) | `bun test test/tmp/verify/capture.test.ts --timeout 200000` | 6 pass, 0 fail; 12 files in `docs/dev/cleanse/captures/` | verified |
| V2 | Audit A15: AskUserQuestion on an open command turn (default proxy config, command with `edit: ask`) | `bun test test/tmp/verify/askUserQuestion.test.ts` | Tools sent: Bash, Glob, Grep, ListAgents, PowerShell, Read, ReportFindings, Skill, ToolSearch; AskUserQuestion neither loaded nor deferred; note says it is disabled. No defect. | verified |
| V3 | Audit A16 reproduction (before fix): background job started under `/careful` (`edit: deny`), user switches to `/loose` (`edit: allow`), job ends | `bun test test/tmp/verify/turnRules.test.ts` | Request 3 (`/loose` turn) offers `write`; request 4 (wake turn from the `<background_shell>` notice) does not; the model's `write` call became `invalid`. Old command's rules came back. | verified (bug reproduced) |
| V5 | Existing turn-flow scenarios (Claude Code fake model, Claude Agent, command permissions) | `bun test test/provider/claude-code/{fakeModel,commandPermissions,steering,queue,backgroundShell,taskModelOverride}.test.ts test/provider/claude-agent/fakeModel.test.ts test/commandPermissionsFlow.test.ts --timeout 300000` | 59 pass, 0 fail, 8 files, 376 s | verified |
| V6 | Native flows: fork, revert, compaction, subagent | `bun test test/tmp/verify/flows.test.ts -t "fork"` | 1 pass; transcripts as listed in `audit.md` "Turn flows" | verified |
| V7 | Audit A34 reproduction (before fix): native turn, then first Claude Code turn | `bun test test/tmp/verify/flows.test.ts -t "model switch"` | No Claude request within 40 s; `question.list` shows "Claude session lost ... opencode has no Claude conversation on record for this chat". | verified (bug reproduced) |
| V8 | Carried-over change from main (v0.2.423 launcher replaces a resident server on another database: `serve.ts`, `resident.ts`) | `bun test test/config/oc.test.ts` | 31 pass, 0 fail (includes that session's new policy test) | verified |
| V10 | Phase 2 fix: `tui/test/weztermUpdate.test.ts` fixture spawns its `.cmd` through `cmd.exe` on Windows (verdict: test bug; product unchanged) | `bun test test/weztermUpdate.test.ts` (tui) | before: 3 pass, 1 fail (`error: null` from `spawnSync` of the `.cmd`); after: 4 pass, 0 fail | verified |
| V4 | Audit A17 reproduction (before fix): plain typed message after built-in `/prompt` | same file | `write` not offered on the plain turn; request carries `[Active command: /prompt ...]`. | verified (bug reproduced) |
