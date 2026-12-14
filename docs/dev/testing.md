# Testing: failures, fake-model, pane, and perf checks

Read before running or writing provider, pane, or perf tests, and before judging a test failure.
The general rules (no mocks, run from package dirs, probes) are in `AGENTS.md` "Testing".

- A failing test is fixed in the same change (product or test); failures that are known and not yet fixed are listed once, in "Known failures" at the end of this file. Whole-suite runs need `--timeout 30000` (see `AGENTS.md` "Testing"). On 2026-11-18 (macOS) core, tui, and schema passed with 0 failures; the opencode suite's remaining one-off failures, unreproduced, are in that day's build notes.
  - Fixed 2026-11-17: tuiPane "claude warm-up palette opens the schedule dialog" counted Down presses past a "Time format" row the schedule dialog no longer has (selection starts on the mode row), so it landed on Save; it also reopened the palette over the open dialog, whose own "Search" box matched the wait. Pane suite 16/16 on macOS.
- On macOS, `keychainStubEnv` (`test/lib/cli-process.ts`) puts a failing `security` stub first on PATH for every `cliIt` and pane run, so nothing a test starts reaches the real Keychain or shows "Keychain Not Found"; calls are logged to `<home>/security.log`.
- Fixed 2026-11-17 (v0.2.376), the former macOS fakeModel/steering/warm-up entries: the cli fixture home was not realpath'd (`/var` vs `/private/var`); fake summaries lacked `<summary>` tags (CLI 2.1.322 re-asks); fake 400/404s were queued per retry (now `llm.errorEvery`); plugin.log reads raced its 100 ms flush; held steers were written in the same tick as the proxy result (product fix: `stdinFence`); spawns inherited a parent Claude Code session's env (product fix: `HOST_SESSION_ENV`).
- Shell-dependent: `steering.test.ts`, "cancel retires written unread input after visible content" fails nearly every run when `bun test` starts from the Claude Code Bash tool (Git Bash), on v0.2.327 code too ("abort signal received mid-turn" missing); passes 3 of 3 from PowerShell (2026-11-02, v0.2.329). Run this file from PowerShell; do not bisect a failure seen only from Bash.
- Fake-model scenarios: agents may run, on their own, `bun test` files that drive oc or the Claude Code CLI against `TestLLMServer` (`test/lib/llm-server.ts`, including its Anthropic `/v1/messages` endpoint) with isolated temp data (`XDG_*`, `CLAUDE_CONFIG_DIR`). No build, no install, no real tokens. Example: `test/provider/claude-code/fakeModel.test.ts`. Fake-model and pane tests are free: `claudeEnv` points `ANTHROPIC_BASE_URL` at `TestLLMServer`. Real-model runs (`.scripts\claudeRealFlow.ps1`, which sets `OC_REAL_MODEL=1` for `realModel.test.ts`) spend the user's Claude plan usage. Agents never run that script or set `OC_REAL_MODEL`, by any route (including `Start-Process -UseNewEnvironment`), unless the user asks for that run in the current turn. The script asks the user to type yes before spending. Agents never read or print the saved token (`%LOCALAPPDATA%\oc\claudeFlowToken`).
- Windows temp dirs sit under the real profile, so parent-folder lookups leak `C:\Users\<user>\.claude\CLAUDE.md`, `AGENTS.md`, and `~/.agents/skills` into fake-model runs. Reuse `test/provider/claude-code/chatFixture.ts`: `claudeEnv` (`CLAUDE_CODE_DISABLE_CLAUDE_MDS`), `initRepo` on a project subfolder (not the fixture home: its bun cache makes git snapshots slow), `outsideProfile` (`C:\ocTestTmp`), and `expectIsolated`.
- TUI pane checks (`test/provider/claude-code/tuiPane.test.ts`) are opt-in with `OC_TUI_PANE=1` and agents may run them. They use a test-owned headless `wezterm-mux-server` with its own config and socket; every `wezterm cli` call needs `--no-auto-start` and that explicit socket (an inherited stale `WEZTERM_UNIX_SOCKET` auto-spawns a stray server). The pane runs `bun run --cwd packages/opencode src/index.ts <project>` (bunfig preload), 160 columns (sidebar hides at <=120). Esc interrupts only on a second press within 5s. Never spawn oc without overriding `OPENCODE_DB`: the user's shell may point it at the real DB (source runs without it default to `oc-local.db` in the real data dir). On Windows WezTerm overlays the registry's `HKCU\Environment` (which may set `OPENCODE_DB`) on every pane's env, so isolation vars go in the test config's `set_environment_variables`, not only the server env.
- Performance probes (`packages/opencode/test/perf`) are opt-in with `OC_PERF_PROBE=1`, Windows only, and agents may run them: `pwsh -NoProfile -File src\packages\opencode\test\perf\run.ps1 <all|M1-M6|P1-P11|cleanup>` (no P5; P11 spends real model usage). Same pane, isolation, and identity-cleanup rules; runs land in `C:\ocTestTmp\ocPerfRuns`. Compare before/after only from runs on the same setup; see its `README.md`.
- Spawned oc and `claude` children get `hostEnv()` (`test/lib/cli-process.ts`), which drops inherited `CLAUDE*`/`ANTHROPIC*` vars: run from a Claude Code session they change what the CLI sends (desktop entrypoint adds a background status request).
- Pane cleanup may stop only processes the test started: anchor on the mux server's CIM creation time recorded at spawn, walk descendants whose creation is no earlier than their live parent, recheck each identity before stopping, compare CIM to CIM. Never `taskkill /T` or PID-only trees (reused PIDs reached unrelated processes). If identity cannot be proven, leave processes and fail loudly.
- Every new Claude-provider feature gets a fake-model scenario, plus a pane check when it changes what the TUI shows.

## Adding a committed test

All must hold:

- It guards a bug that really happened, or a contract the user cares about:
  data or file safety, parsing and file formats, security, usage spend, process cleanup.
- It checks behavior through the public entry point: return value, file on disk,
  exit code, HTTP response, rendered screen state.
- It would fail on the code before the change. Say why in one line.
- It uses inputs the real caller sends.
- It goes in the nearest existing test file, one test per bug.

## When an existing test fails

Classify it before editing:

| Verdict | Meaning | Action |
| --- | --- | --- |
| regression | The code broke behavior the test rightly guards | Fix the code |
| intended change | The test pinned behavior the user asked to change | Update the assertion; report it |
| change detector | Fails on wording, a rename, or a refactor; behavior unchanged | Rewrite it to check behavior, or delete it; report it |
| known failure | Listed in "Known failures" below | Leave it |

Never change an expected value only to make a test pass.

## Known failures

The one list of tests that fail today and are not fixed. Remove an entry in the change that fixes it.

- Mac-only (recorded 2026-11-18): `buildNotesChanged.tests.ps1` and `installDir.tests.ps1` (Windows path literals); tui `dependencies.test.ts` "finds Git Bash"; tui `openSidebar.test.ts` pooled-live (real Keychain); `test/provider/claude-code` per this file.
- opencode suite one-offs on macOS (2026-11-18): unreproduced, listed in that day's build notes.
- Shell-dependent: `steering.test.ts` "cancel retires written unread input after visible content" (see above): run it from PowerShell.
- Intermittent, opencode (recorded 2026-11-23): `session/prompt.test.ts` "@<agent>:<level> resolves to an agent part that keeps the level" (`resolvePromptParts` pushes parts from unbounded concurrent lookups, so their order varies); `session/scheduledResume.test.ts` first test hit Windows `EPERM` on its atomic rename once and passed on rerun.
- httpapi exerciser, `effect` mode (recorded 2026-12-13, same on the pre-cleanse commit `7e29db2`): `GET /agent/sub` `app.agent.sub.list` "subagent list should return the seeded entry with its file" (230 pass, 1 fail); the `coverage` and `auth` modes pass the same route. `bun run test:httpapi` and `.scripts\test.ps1 -Category httpapi` stop on it.
- Windows, tui (recorded 2026-11-22, same on clean v0.2.407): `questionRestored.test.tsx` 4 tests (no Sync provider around `QuestionPrompt`); `pwshUpdateMac.test.ts` "classifies each install method by its real path" (POSIX path literals).
