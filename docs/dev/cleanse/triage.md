# Phase 2 triage

Every active row of `FORK.md` (121 rows; its header says 120, fixed in the Finish step) gets one verdict:

- **keep**: works, or should. Evidence column says what was checked.
- **fix**: broken or fighting the user; fixed in Phase 3 when the fix is clear, otherwise the fix is described.
- **cut**: obvious only (dead code, cannot work, superseded). Debatable items are under "Proposed cuts" and the code stays.

Baseline evidence (2026-12-13, before any change): `bun test --timeout 30000` per package. core 1100 pass / 0 fail. tui 784 pass / 6 fail: 5 are in `docs/dev/testing.md` "Known failures" (`questionRestored.test.tsx` x4, `pwshUpdateMac.test.ts`), 1 is new: `weztermUpdate.test.ts` "reports an install that finds WezTerm already current" (row 11 below). opencode suite: see `verification.md` V9. Claude Code, Claude Agent and command-permission scenarios: 59 pass (V5). "Tests" in the evidence column means the named area's tests passed in that baseline; "live" means a live check that this run cannot do (installs, real logins, UAC) and stays listed in FORK's "What's left".

## Feature rows

| # | Row | Level | Verdict | Evidence and notes |
| --- | --- | --- | --- | --- |
| 1 | Claude Agent provider (upstream port) | medium | keep | Capture `claude-agent` (clean prompt, 31 MCP tools); 4 fake-model scenarios pass. Re-synced in Phase 4. |
| 2 | Claude Code as the agent | high | **fix** | Prompt path: A1 (false "press continue" hint), A2 (personal skills line), A3 (personal `imp` example), A8 (appended prompt frozen per process), A34 (false "session lost" question on first Claude turn after another model). Scenarios pass otherwise. |
| 3 | Claude account pool | high | keep | `accounts`/failover tests in the opencode suite; live switch unproven (FORK). |
| 4 | Schedule Claude warm-up | high | keep | `warmupFakeModel.test.ts`, warm-up unit tests. |
| 5 | Update Claude Code from the palette | high | keep | `cliUpdate` tests (tui). |
| 6 | Update Claude Desktop (Windows) | high | keep | Unit tests; live UAC flow not runnable here. |
| 7 | Update Codex CLI | high | keep | `cliUpdate` tests. |
| 8 | Update ChatGPT Desktop (Windows) | high | keep | Unit tests; live not runnable. |
| 9 | Update Claude/ChatGPT Desktop (macOS) | high | keep | Mac only; not runnable here. |
| 10 | Update PowerShell | high | keep | Unit tests; `pwshUpdateMac` "classifies each install method" is a known Windows failure (POSIX literals). |
| 11 | Update WezTerm | high | keep (test fixed) | Baseline failure `weztermUpdate.test.ts` "reports an install that finds WezTerm already current" was the test's own fixture: it spawned a `.cmd` file directly, which Windows Bun refuses without a shell. The product reached the fixture fine once the test read its version through `cmd.exe`. Fixed in Phase 2 (V10). |
| 12 | Third party update progress and auto confirm | medium | keep | `thirdPartyUpdates` tests. |
| 13 | Output limits fit the context window | high | keep | Audit A18; fake-model tests. |
| 14 | OpenAI-compatible model quirks | high | keep | `compatibility.test.ts`. |
| 15 | Native `oc` launcher | ~done~ | keep | |
| 16 | Run after turn and revive | high | keep | `revive*` tests; live revive not runnable (would stop the owner's oc). |
| 17 | Reload project config | high | keep | Tests. |
| 18 | Update oc (temporary: source sync) | medium | keep | Must-keep. Dead read: `SKIPPED_VERSION` kv key is read but never written since v0.2.349 (cut, see Cuts C2). |
| 19 | Separate home vs OC directory | high | keep | |
| 20 | New-session project picker | high | keep | |
| 21 | Startup loading animation | high | keep | |
| 22 | Resident background server | medium | keep | Must-keep; `oc.test.ts` 31 pass (V8). |
| 23 | Native `opencode` binary | medium | keep | Must-keep. Built and driven at the end of the run. |
| 24 | Start server at sign-in | high | keep | `startup` tests; live sign-in not runnable. |
| 25 | Export, import, and tailnet sync | medium | keep | `ocItems`/`ocSync` tests (core 0 fail). Dead key: `allowImport` in `_MACHINE_OC_KEYS` kept on purpose (keeps an old key out of sync). |
| 26 | Mirror oc source between machines | medium | keep | `ocMirror` tests. Two `TODO: drop once no machine runs v0.2.382/394` shims stay: peers cannot be checked from code. |
| 27 | `--kill-server` / `--restart-server` / `--shutdown-all` | high | keep | |
| 28 | Faster command startup | ~done~ | keep | |
| 29 | Lighter TUI startup payload | high | keep | |
| 30 | All-projects session list | ~done~ | keep | |
| 31 | Send prompt and stay on Home | high | keep | |
| 32 | Start a session with no model call | medium | keep | |
| 33 | Session marks | medium | keep | Dead permission keys `session_in_progress`, `session_reopen` in the config schema: no tool asks for them. Kept so old configs still load; noted in report. |
| 34 | Remember this session's model | ~done~ | keep | |
| 35 | Favorite model categories | high | keep | |
| 36 | Don't lose the attached session | medium | keep | |
| 37 | Recover after server restart | high | keep | |
| 38 | Clear interrupted questions | high | keep | |
| 39 | Questions survive closing the window | high | keep | `questionRestored.test.tsx` 4 known failures (test lacks a Sync provider; recorded 2026-11-22). |
| 40 | Dismiss a question with a message | high | keep | |
| 41 | Context limit: compact or hand off | high | keep | Audit A21: handoff kickoff carries the command's rules into the child; decision for the owner. |
| 42 | `/btw` side questions | high | keep | `btw.test.ts`. |
| 43 | Queue prompts while busy | high | keep | `queue.test.ts` pass. |
| 44 | Scheduled prompts | medium | keep | `scheduledDelivery` tests. |
| 45 | Claude mid-turn steering | high | keep | `steering.test.ts` pass (from PowerShell). |
| 46 | Auto-resume after Claude usage reset | high | keep | Must-keep; `scheduledResume.test.ts`. |
| 47 | Integrated workspace sidebar | high | keep | Must-keep. |
| 48 | Plugins in the sidebar | medium | keep | |
| 49 | Click a path to open it | high | keep | |
| 50 | Click a link to open it | low | keep | |
| 51 | Paste summary off by default | low | keep | |
| 52 | Prompt and command tweaks (upstream 119) | high | keep | |
| 53 | Sub-agents in the sidebar | high | keep | |
| 54 | Real Claude chat cost | medium | keep | |
| 55 | Subagent usage in the prompt bar | low | keep | |
| 56 | Live subagent cards | low | keep | |
| 57 | Sub-agents in their own terminal tabs | high | keep | |
| 58 | Windows file search and script launch | high | keep | Test-only export `placeScript` (`scriptRunner.ts:357`) noted. |
| 59 | Usage meters | medium | keep | Must-keep. |
| 60 | Everything Search (Windows) | high | keep | Special-cases an MCP server named `everything-search`; works only with the owner's companion server. Proposed: document the name in the wiki (it is the only way to turn it on). |
| 61 | MCP connecting status and reconnect | medium | keep | |
| 62 | Markdown agent files | medium | keep | |
| 63 | Agent file hot reload | high | keep | |
| 64 | Tab order and friendly names | medium | keep | |
| 65 | Shared prompt files | medium | keep | |
| 66 | Task model override | high | keep | `taskModelOverride.test.ts` pass. |
| 67 | Subagent reasoning levels | high | keep | |
| 68 | Background subagents by default | high | keep | |
| 69 | Non-interactive run continues after a rejected ask | high | keep | |
| 70 | Default child agent | medium | keep | |
| 71 | Sub-agent management and stopping | high | keep | |
| 72 | Active commands and ordered command steps | medium | **fix** | A16 (old command's rules return on a background notice), A17 (built-in `/prompt` and `/init` stay active), A14 (subagents in a notice-started turn lose the command's rules). |
| 73 | Plan-only command permissions | high | keep | `commandPermissions*` pass. A3 wording. |
| 74 | Built-in `/prompt` handoff | medium | **fix** | A17. |
| 75 | Tool input repair | high | keep | |
| 76 | Time tool | ~done~ | keep | |
| 77 | Clipboard reads only on paste | high | keep | `clipboardReadGuard.test.ts`. |
| 78 | Clipboard tool | high | keep | |
| 79 | Schedule tools | medium | keep | Audit A22 decision. |
| 80 | Other harnesses' skill folders | high | keep | |
| 81 | Jev skill hint for subagents | low | keep (proposed cut) | Off without a TypeSafe key; sends every subagent brief to a third-party service when on. See Proposed cuts P2. |
| 82 | Native Jev tools | medium | keep (proposed cut) | Hidden without a key. See P2. |
| 83 | Native cua-driver tools | medium | keep | 8 tools (8 KB) on every session, subagents too, whenever cua-driver is installed; background input allowed by default. Decision for the owner (report). |
| 84 | Web search providers | low | keep | |
| 85 | Claude settings for every account | medium | keep | |
| 86 | Claude tool guard | high | keep | `toolGuard.test.ts` pass. |
| 87 | Agent square and status in the terminal tab | high | keep | |
| 88 | Terminal font (WezTerm) | high | keep | |
| 89 | Response timestamps | medium | keep | |
| 90 | Unified time settings | medium | keep | |
| 91 | Text selection and copying | high | keep | |
| 92 | Keybind layouts | medium | keep | |
| 93 | Keys and command palette | high | keep | |
| 94 | Notices (toast history) | high | keep | |
| 95 | Don't crash on odd tool text | medium | keep | |
| 96 | Images in prompts | high | keep | |
| 97 | Sticky tool block titles | medium | keep | |
| 98 | Diff hover colors | ~done~ | keep | |
| 99 | Crow session lock | medium | keep (proposed cut) | Env-gated integration with the owner's companion app; names it in a public HTTP route and the SDK schema. See P3. |
| 100 | Steady streaming paint | high | keep | |
| 101 | Smooth streaming (beta) | high | keep | |
| 102 | Daily theme and drac variants (beta) | medium | keep | |
| 103 | Built-in background shell | high | keep | `backgroundShell.test.ts` pass; A16 fix touches its notice. |
| 104 | Transcript views | medium | keep | |
| 105 | Streamed tool arguments | medium | keep | |
| 106 | Read ranges and path shortening | high | keep | |
| 107 | `/revive-single` | medium | keep | Must-keep (revive). |
| 108 | PowerShell build / install / release | ~done~ | keep | Build run at the end. |
| 109 | Build vs user install | ~done~ | keep | |
| 110 | `oc.exe` / `occ.exe` hard links | ~done~ | keep | |
| 111 | Stop processes before rebuild | ~done~ | keep | |
| 112 | macOS support | high | keep | Not runnable here. |
| 113 | Refuse crashing Bun 1.4.0 | high | keep | |
| 114 | Cleaner hidden Windows commands | medium | keep | |
| 115 | Windows setup exe and dependency window | high | keep | |
| 116 | On-disk debug logs | medium | keep | |
| 117 | On-demand profiling and debug paths | medium | keep | |
| 118 | Plugin package management | medium | keep | |
| 119 | Kill all AI processes | medium | keep | Marked a temporary workaround in FORK; still useful. |
| 120 | Separate display version | ~done~ | keep | |
| 121 | Windows-safe generated paths | ~done~ | keep | |

## Features without a FORK row

| Feature | Verdict | Notes |
| --- | --- | --- |
| Automatic oc session names (FORK prose section) | **fix** | A10/A11/A12: hidden `rename` agent pinned to a free Zen model, hardcoded fallbacks, personal title examples. |
| Todos toggle (FORK prose section) | keep | |
| OpenCode deals (`tui/src/opencodeDeals.tsx`, palette "OpenCode deals", `/deals`) | keep (proposed cut) | Undocumented anywhere (FORK, README, wiki). Every TUI tab checks api.fxtwitter.com, syndication.twitter.com and the Zen pricing page 1 minute after start and hourly, and toasts new posts. See P1. Documented in FORK in the Finish step. |
| `instructionsByModel` and `@` imports in instruction files | keep | General features; A23/A24. |
| `session_tail` tool | **fix** | A13: Claude Code only. |
| `rename_file`, `models`, `session_rename`, `task_cancel` tools | keep | Part of the rows they serve. |
| Claude Code `hostApi: "v2"` dialect (`provider/claude-code/hostTools.ts` `V2_TOOLS`, `translateStreamForHost`, v2 branches) | keep (proposed cut) | Only an OpenCode 2 entrypoint would set it, and oc has none; a user could still set `hostApi` in provider options, so it is not provably dead. See P4. |

## Cuts (obvious: dead code)

Executed in Phase 3. None removes a user-visible feature, so none goes to SCOPE.md "Retired oc features" except where noted.

| # | What | Why obvious |
| --- | --- | --- |
| C1 | `prepareSessionDirectoryMove` (`provider/claude-code/sessionManager.ts:631`) | No caller since work copies (`/work`, `/done`) were retired in v0.2.171; nothing sets `movedTo` any more. The reader stays so a `movedTo` already saved in `sessions.json` still loads. |
| C2 | `SKIPPED_VERSION` kv read (`tui/src/reviveCommands.tsx:463`, `app.tsx`) | Written nowhere since v0.2.349; the check can never be true for a new install. Old saved values are ignored. |
| C3 | `asRecord` (`opencode/src/util/record.ts`), exported types `WarmupAccountType`, `WarmupStateType` (`server/.../groups/global.ts`), `UpdateProgress` (`tui/src/updateProgress.ts`) | No users anywhere, tests included. |
| C4 | `multiStepContinuation` provider option (after A1 removes the hint it controlled) | Nothing else reads it; an old config that sets it still loads (provider options are free-form). |

## Proposed cuts (debatable; code left alone)

| # | What | Reasoning |
| --- | --- | --- |
| P1 | OpenCode deals tracker | Personal interest, undocumented, scrapes unofficial X endpoints (fxtwitter, syndication) from every TUI tab hourly with no opt-in. If kept, it should at least be off by default and documented. |
| P2 | Jev tools and Jev skill hint | Tied to one paid third-party service; the skill hint sends every new subagent brief to api.typesafe.ai. Off without a key, so no harm by default. |
| P3 | Crow session lock | Integration with the owner's own companion app; adds Crow-named fields to a public route and the SDK. Off unless its env vars are set. |
| P4 | Claude Code `hostApi: "v2"` dialect | Dead in practice (no OpenCode 2 entrypoint), but reachable through a provider option. |
| P5 | `ocMirror` compatibility shims for v0.2.382 and v0.2.394 peers | Likely no such peers remain; cannot be proven from code. |
| P6 | Kill all AI processes | FORK calls it a temporary workaround for runaway memory with an unknown cause. |
