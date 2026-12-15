# RULES FOR AGENTS - WRITTEN BY HUMAN. NEVER MESS WITH THIS SECTION

1. You may not delete previous sections that are not yours
2. Insert new session notes immediately under `# Historical entries (newest first)`. Newest entries stay on top. Do not append at the end of this file.
3. You should date and time the notes
4. Reference previous notes and other relevant sections
5. Make sure mistakes and errors are EXTRA highlighted, so we never make the same mistake twice
6. NEVER, EVER, EVER, UNDER ANY CIRCUMSTANCES DELETE ANYTHING FROM THIS FILE

# AGENT NOTES BEGIN HERE - THIS IS WHERE YOU WRITE

File layout: rules and summaries above; historical session entries below, newest first. Agents add each new entry at the top of that historical section so the insert line and the start-reading line stay the same.

## Entry format

Use skills `base/build-notes` (insert) and `base/build-notes-archive` (rotation) for heading, Agent/User shape, and StrReplace method.

## Archive Rotation

See skill `base/build-notes-archive` for trigger (>1000 lines), verbatim rename to buildNotes.archiveN.md, and fresh-file shape.

## Agent Note Language

- Keep `### Agent` notes dense, factual, and written for the next agent.
- Use short, agent-forward vocabulary: `Added`, `Fixed`, `Removed`, `Moved`, `Changed`, `Kept`, `Blocked`, `TODO`, `Risk`, `Note`, `MISTAKE`, and `ERROR`.
- Omit articles and filler words when meaning stays clear: `Fixed null path crash; early return` is preferred over `Fixed the crash caused by a null path by returning early`.
- Keep one idea per bullet.
- Include file, type, method, cause, result, invariant, or risk only when useful for future work.
- Do not shorten away information needed to continue safely.
- Use `MISTAKE:` for an agent-caused mistake, process violation, or incorrect change. Make it explicit and explain the prevention rule.
- Use `ERROR:` for an observed product, build, runtime, or tooling failure that is not necessarily caused by the agent.
- Keep the `Meta` line compact: model, mode, phase, and status.
- Follow `Meta` with a `Version` line holding the project's current version (`none` when the project has no version file). The heading carries the same value: `## <date> - v<version> - <title> - <model>...`.
- Keep `### User` notes in normal plain English. Do not use grug shorthand.

Example compact Agent notes:

```md
### Agent
- Meta: GPT-5.6 Luna; build; completed
- Fixed `Thing::run`: null path crash; early return
- Added `Parser::read`: shared by A/B; removes dupes
- Kept `LegacyMode`: external callers depend on it
- MISTAKE: edited release notes; agents must paste release text in chat only
```

### MISTAKES - NEVER REPEAT
- Agents have wiped buildNotes files in other repos. INSERT ONLY during normal work: add a new entry immediately under `# Historical entries (newest first)`. Never truncate, overwrite, rewrite, compact, or append at EOF. Never use the Write tool on an existing `buildNotes.md` unless the user explicitly orders a one-time migration. The documented archive rotation is the approved migration when the line threshold is exceeded.
- NO EM DASHES (U+2014) anywhere. Use `-` or `:`.
- Do not edit `buildNotes.txt` from agent sessions; paste release notes in chat for the user.
- Do not create `.md/buildNotes.md`, `.md/.buildNotes.md`, or `.md/buildNotes.txt`. Agent history and user release notes are root `buildNotes.md` and root `buildNotes.txt`.

### Project invariants (do not regress)
- Isolated upstream lives at `UPSTREAM\opencode`; custom source stays in the parent checkout. Port upstream fixes by hand per `UPSTREAM-SYNC.md`; no unrelated-history merge; do not commit/push unless asked.
- Version SoT is `.version\version` (maintenance display only; do not bump OpenCode package version). Agents never edit `buildNotes.txt`.
- Default branch is `main` (`v1` is the UPSTREAM checkout). Do not ship `opencode.exe` compiled with Bun 1.4.0 (`bun:ffi` TUI crash).
- Do not treat empty tool lists as compaction. Protect local `.scripts`, `.version`, `AGENTS.md`, `SCRIPTS.md`, `buildNotes.md`, `UPSTREAM-SYNC.md`, `CONTEXT.md`, TUI display-version, and custom declaration fixes during upstream apply.
- Installer may stop running `opencode` processes; do not kill them from other agent work. Live install often blocked while `C:\Users\user\Apps\opencode\opencode.exe` is in use.

# Cumulative Summary

Budget (AGENTS.md "Build notes"): at most 80 lines and 12 KB. Current invariants, open risks, and live rules only.

## Agent
- Archives 1-18 hold the full history verbatim; never edit them. Old 60 KB summary: `git show 661a21b463:docs/buildNotes/buildNotes.md`. archive17 covers v0.2.345-v0.2.371; archive18 runs through v0.2.407.
- Rules already in `AGENTS.md`, `docs/dev/*.md`, `FORK.md`, `SCOPE.md`, or `principles.md` are not repeated here. Read those first.
- Upstream: port by hand per `UPSTREAM-SYNC.md`, no unrelated-history merge. Synced through OpenCode v1.19.3 (v0.2.271). Vendor patches in `src/patches` (`@opentui/core@0.5.14`, `opentui-spinner@0.0.7`) need a refresh on upgrade.
- Process safety: stop only processes with proven creation-time identity (CIM on Windows, libproc on macOS). Never PID-only or whole-tree kills; unknown ownership leaves the process alive.
- Bun 1.4.2: `spawn(..., { detached: true })` of pwsh exits 0 without running (use the Start-Process launcher; the hidden pwsh hop keeps the resident alive). Two concurrent `fs.rename` of one source both fulfil: use exclusive `wx` create as a lock.
- `Bun.file(...).exists()` caches per object: use a fresh `BunFile` for changing state.
- Claude tools: restricted command turns use oc proxies, ordinary turns keep native tools; closed turns build `--tools` only from `CLAUDE_NATIVE_TOOLS`. `proxyTools` lists must include `run_after_turn`, `time`, `schedule`. Worktree, cron, wakeup stay off.
- Claude prompt cache: keep the live clock out of the system prompt (the `time` tool serves it).
- Claude accounts: pool persists in `account-pool.json`; failover only on error results, ranked by most 5-hour usage left. An account switch retires the CLI conversation and catches up with a bounded `resumeBlock`, never a full history paste. API credit rollover only when every login is limited.
- Claude on macOS: the CLI keys its Keychain login on whether `CLAUDE_CONFIG_DIR` is set; the default account keeps the inherited env (`warmupEnv`, same rule as `accountManage.ts` `runAuth`). Warm-up cap 24 times per day.
- Claude steering: `--replay-user-messages`; a message's settings compare by difference; an unmergeable message ends the turn after the current tool (`maybePreempt`); `isWakeTurn` checks only the newest message. Non-Claude loops read QUEUED edits through `session/intake.ts`.
- Claude Code 2.1.309+ sends a tool-less naming request on a chat's first turn: match fake-model scenario requests by tools.
- Notices stay provider-neutral in `tui/src/feature-plugins/system/notifications.ts`. Claude `logger.ts` warn/error go to `opencode.log` (`channel=claude-code`), not toasts. Toasts sit right above the prompt.
- Commands, skills, and agent markdown hot reload by fingerprint with per-file last-good. Keep the Command -> Skill lock direction; commands win name collisions.
- Palette entries go in category `oc`; `Session` entries are hidden from the oc palette. Check namespace and palette filters before calling an entry reachable. Push behavior comes from a command frontmatter flag, never the `agent-push` name.
- Slash commands: pasted, quoted, or fenced text never runs commands (`typedSlashCommands`). The newest command stays active (`session/activeCommand.ts`); 2+ commands queue as ordered steps (`split`, `whenBlank`).
- A command switch needs the user's Switch in the `mode_switch` form (`suggest: true` targets). Revive commands may sit inside a chain.
- Queue and schedule: `session_queue` (`run_at`, `target`, `message_id`) with durable claims in `scheduledDelivery.ts`; `alt+return` only queues.
- Queue adds are one-transaction batches (`SessionQueue.add(sessionID, inputs)`, HTTP `batch`) through one TUI `queueSends` chain; a blank-step question closes when its entry changes.
- Session metadata is public API: no internal keys there; provider state goes in provider storage.
- TUI: a plugin sidebar root `<box>` must always render (an async `<Show>` root leaked OpenTUI buffers until the chat froze). Bootstrap uses the provider summary (`Provider.SummaryResult`), not the full provider list.
- TUI: opentui marks every mouseup on selectable text as dragging; read its event flow before trusting event flags. Shared `DialogSelect` timing changes need `local.test.ts`, `subagentDialog`, and `commandPalette` runs.
- Keybinds: a new `keybind.ts` Definition needs a `packages/tui/script/keybindDocs.ts` regen; `prePush.ps1` checks it. macOS app shortcuts move to cmd (`TuiKeybindPreset.mac`).
- Security kept: `/update` checks SHA-256 and refuses a dirty or ahead source (`ocSource.unsafe`); `launchDetached` uses `OC_LAUNCH_ARGV`; editor launch is quoted; Cursor proxy keeps SSRF, symlink, git-credential guards.
- Settings sync (tailnet, port 4097): exclusions both ways, all-or-nothing writes, symlinks stay linked.
- Revive: skips the build on an unchanged source fingerprint, builds with the window open (`--revive-prepare`), copies `oc` to `opencode`; `prepareStop` before any TUI kill. No `--version` checks on the server start path (macOS checks new binaries serially).
- macOS: platform helpers carry `win32` and `darwin` branches; callers stay neutral. Details: `docs/dev/macos.md`. First launch of each new executable path costs about 1.6 s. Agent shell is zsh; pwsh agent commands skip the profile; a background `opencode run` needs `< /dev/null`.
- Installer: Inno Setup plus WPF `ocSetup` (`oc oc deps`). Default-styled WPF controls need an explicit Foreground; read-only bindings `Mode=OneWay`; build XAML edits before handoff.
- Tests: a new network call reachable from shared paths needs its env key cleared in `test/preload.ts`. `OPENCODE_DISABLE_CONFIG_INSTALL` blocks plugin installs in tests. Build test sessions the way real callers do (synthetic init message).
- Public fork: scan for private paths before every push. History rewritten once (`backup/pre-rewrite`).
- Risk: Claude `persistSessions`/`persistPool` are last-writer-wins across oc and native; no real-limit failover acceptance check; failover ranking uses stale readings for unpolled accounts; long `Monitor` watches hold an account switch.
- Risk: `revive.ts` `consoleStart` still uses `/v:off` with `%VAR%`; `.bat`/`.cmd` through Start-Process are re-parsed by cmd; Codex OAuth callback listens on all interfaces.
- Risk: sidebar usage refresh does not see busy sessions in other windows; `disabledSubagents` metadata PATCH is read-modify-write; a crash-retried queued command claim reruns pre-prompt side effects.
- Risk: a revive chain with no TUI on the session holds the queue; `!` shell commands no longer load `.bashrc`/`.zshrc`; cua "Allow always" lasts until restart; agent-level pattern limits are not enforced on Claude's native Edit/Write on ordinary turns.
- TODO: `POST /agent/sub` bad input returns 500; a test rewrites tracked `packages/opencode/config.json`; `backgroundable` treats CLI-run bash parts as movable; `shortModelName` `.$1.$2` bug in `dialog-subagents.tsx`; `keybindDocs.ts` has no Mac column.
- TODO: installer VM first-install checks pending (`DefaultAppDir`, compression dictionary, uninstall of a retargeted `.lnk`); Windows-only `revive.test.ts` cases and the revive plan's live checks not run since v0.2.343.
- TODO: Mac-only failures: `buildNotesChanged.tests.ps1`, `installDir.tests.ps1` (Windows path literals), tui `dependencies.test.ts` "finds Git Bash", tui `openSidebar.test.ts` pooled-live (real Keychain); `test/provider/claude-code` per `docs/dev/testing.md`.
- MISTAKE rule: never end an Edit replacement in whitespace. Removing lines with Edit can join neighbors: match the whole line with its newline, then diff against HEAD.
- MISTAKE rule: run both sides of a bisect from the same shell. Probes of `Global.Path` run outside `bun test`. Probes that type into the prompt go through `ocTui` only.
- MISTAKE rule: confirm a regression test fails on old code in a temp copy, never by overwriting working files. Read the mechanism a test contends on before changing its timing.
- MISTAKE rule: trace cancel paths through `cancelBackgroundJobs` before promising notice behavior. Never derive layout from free text when structured fields exist.
- MISTAKE rule: Claude under oc uses the native task tool, never shell `opencode run`. An unquoted YAML colon once silently dropped a whole agent family: validate agent files after editing.
- MISTAKE rule: check file mtimes before editing when a handoff may be live. A user "stop at repo root" decision applies to every live config path.
- MISTAKE rule: `Test-Path -PathType Container` before copying into a folder. PowerShell `$HOME` is read-only: use a test home. `Start-Job` dies with its shell: use the harness background tool.
- MISTAKE rule: never bypass the real-spend guard through a fresh environment. Compile generated AppleScript with `osacompile`. Count buildNotes lines and rotate before inserting, not after.
- MISTAKE rule: project files only through Edit/Write, never shell heredocs or inline Python. Run SDK build scripts with `bun`. Async spawn when a probe calls back into its own server.
- MISTAKE rule: `git fetch` and check `main...origin/main` before bumping. Commit or stash before anything that rebuilds or updates from source (`/update` once reset uncommitted work away).
- MISTAKE rule: a tool that claims a side effect must perform it and report the real result. Subagents of a lead-owned session must not bump the version or write build notes (2026-11-17: two subagents each bumped, one left a half-done rotation).

## User
- oc is a fork of OpenCode that ships as two programs from one build: `oc` with a background server, and `opencode` in its own window. It runs on Windows and on Apple Silicon Macs. It is public on GitHub; the README is a short pitch and the wiki holds the user docs.
- Models: Claude Code, Claude Agent, Cursor, and OpenAI models sit in one model list. Favorites can be grouped into colored categories. Claude models come from the public model list (`/updateModels`).
- Claude Code: several logins with a manager, automatic failover to the login with the most usage left, API credit rollover when every login is limited, auto-resume after a reset, scheduled warm-ups (up to 24 a day), mid-turn steering, and chats that keep their conversation across forks and logins.
- Usage: the sidebar and Usage menu show limits, reset times, plan renewals, and each Claude login (grouped or table layout), with a calendar of upcoming resets.
- Prompts: queue with Alt+Q (Cmd+Option+Q on Mac), schedule for later with Alt+S, chain slash commands including `/revive`, and ask a side question with `/btw`. Pasted text never runs commands.
- Commands: the last one you send stays active, several in one message run in order, and the model can ask to switch.
- Subagents: live cards while they run, context use in the prompt bar, a per-chat off switch, a dialog to pick models and logins, optional terminal tabs, and Esc stops the main turn first and then the subagents.
- Sessions: global list with marks and filters, automatic names, cleanup of finished sessions, scheduled prompts, and oc's own `oc.db` so stock OpenCode cannot break it.
- Palette and sidebar: the oc palette (ctrl+o, cmd+o on Mac) is grouped by job and every entry has a description; any entry can become a sidebar button; sidebar style, position, width, and visibility are settings.
- `/revive` rebuilds and reinstalls oc from source with the window open and reopens your tabs; `/update` installs releases and verifies the download; a Windows setup exe and the "oc Dependency Installer" set up a new machine.
- Settings: export and import by file, import from another oc over Tailscale, and ongoing tailnet sync between machines.
- Tools built in: background shell, Jev, cua computer use with permission prompts, time, scheduling, clipboard, `/killall`, third-party harness updates (including WezTerm nightly), and PowerShell update.
- Look and feel: themes are separate for oc and opencode, with drac variants and an optional daily theme; a Notices list keeps every popup; chat links open on click in a chosen browser.
- Removed over time: `oc single`, ocdebug, command markers, `/work` and `/done`, `/bgRun`, SuperPlan/SuperGo, ChatGPT Web and Claude Web, sharing, and the README line count.

# Historical entries (newest first)

---

## 2026-12-14 (~21:09) - v0.2.425 passesPee - Preserve approved commits in agentPush - GPT-6.3 Astra, default reasoning; Implementation

### Agent
- Meta: GPT-6.3 Astra; default reasoning; Implementation; completed
- Version: v0.2.425 passesPee
- Bound `.scripts/agentPush.ps1 -ApprovedRange` to both ends of the reviewed Git history. Preserved app-path checks and the full pipeline when retrying existing commits.
- Verification: tested approval, mixed history, checkpoint folding, quick-mode blockers and full retries with a stub prePush, including a disposable wiki against a disposable local Git remote.

### User
Push
- Approval keeps existing commits intact and expires if the commit list changes.
- Retry a failed push without creating another commit.

---

## 2026-12-13 (~22:15) - v0.2.424 speedrunnersUnderconsumer - Cleanse: prompt path audit, turn-rule fixes, upstream v1.19.6 - Claude Opus 5.5, low reasoning; Agent

### Agent
- Meta: Claude Opus 5.5; low; Agent (autonomous /goal run, branch `oc-cleanse`); completed, live unverified (Claude Code, Claude Agent, OpenAI paths checked on fake models only)
- Version: 0.2.424 speedrunnersUnderconsumer
- Full record: `docs/dev/cleanse/` (`report.md`, `audit.md` A1-A34, `triage.md` all 122 FORK rows, `verification.md` V1-V31, `captures/`, `proposedConfig.md`).
- Fixed `session/prompt.ts` + `command/index.ts`: built-in `/init` and `/prompt` carry `oneShot`; their turn sets `ocActive: null` and a "this turn only" header, so `/prompt`'s `edit: deny` no longer sticks to later typed messages.
- Fixed `tool/task.ts` `notifySession` and `tool/shell.ts`: notices carry no `turnPermission`; `continuedTurnRules` gives them the rules at the latest user message. Old behavior brought back a command the user had left.
- Fixed `session/tools.ts`: `turnPermission` comes from `SessionTools.resolve` input `commandPermission` (prompt.ts passes `lastUser.permission`, already continued); subagents in notice-started turns no longer lose command rules.
- Fixed `provider/claude-code/sessionSync.ts`: no recorded loss and no earlier Claude reply (`CLAUDE_CODE_HISTORY_OPTION`, set in `llm/request.ts` from `prompt.ts` `claudeCodeHistory`) starts Claude with a notice instead of the "Claude session lost" question.
- Fixed `agent/agent.ts` rename agent unpinned (was `opencode/muse-spark-1.3-contributor-free`); `session/titleGen.ts` fallback is the session model (was hardcoded free Zen + `openai/gpt-6-luna`). Without Zen, auto names never ran.
- Removed from Claude Code append (`prompts.ts`): `MULTI_STEP_TASK_HINT` ("press continue", false) with option `multiStepContinuation` (SCOPE retired row), and the `~/.claude/skills` "desktop app" line. `mode_switch` hint and `modeSwitch.txt` no longer name `imp`/mockup.
- Changed `tool/registry.ts`: `session_tail` only for Claude Code providers.
- Removed dead code: `prepareSessionDirectoryMove`, `SKIPPED_VERSION` read, `asRecord`, `WarmupAccountType`, `WarmupStateType`, `UpdateProgress`; personal names in comments and `title.txt` examples.
- Ported upstream v1 through `c618499abc` (v1.19.6): `bbad8f350f` rpc errors answered, `ec80b0cc0e` image cap (`boundImages`), `b782d9d7f6` PTY auth by routed path, `b01498d3ff` unused files. Package versions 1.19.6, `baselineSha` updated. Record-sync merge (`git merge -s ours`) NOT made: run forbade merges; owner step.
- Re-synced Claude Agent `upstream/` from `173f6c6` to dev `a8d9916a9d`; `storage.ts` gains `remove`/`scan` with `%xx` key encoding; `catalog.ts` keeps renamed model IDs (hidden, `deprecated`) and brands names "Claude ...". Left out `claude/websearch.ts` (needs V2 plugin type). `convert-claude-stream.ts` `// oc`: limited Failure instead of `AIError`.
- Kept open: A8 Claude Code appended prompt frozen per conversation. Tried `processSettings` hash + respawn; CLI 2.1.346 keeps the resumed conversation's appended prompt (V12), reverted. Fix idea: changed instructions as a `<system-reminder>` in the next user message.
- ERROR: httpapi exerciser `effect` mode `GET /agent/sub` fails (230/1); same on pre-cleanse `7e29db2` (temp worktree). Added to testing.md Known failures.
- ERROR: owner's saved OpenCode Zen key rejected ("Invalid credential"); free models work with `OPENCODE_AUTH_CONTENT={}`.
- Note: owner config, not oc: `ponytail` plugin appends its ruleset to every system prompt (Claude Code too, via oc instructions); `opencode-planner@latest` rewrites `plan`/`general`/`explore`. See `proposedConfig.md`.
- MISTAKE: Phase 3 commit first included captures with the owner's profile path; folded a scrub into it before any push. Rule: scrub `docs/dev/cleanse/captures` after every capture run (progress.md lists the replacements).
- Verification: before/after fake-model probes for every fix (V3-V4, V7, V12-V17, V20-V24); scenario suites 193 pass; `.scripts\test.ps1` unit all 0 fail except tui's 5 known, typecheck exit 0, httpapi 1 known; re-capture V27; `.scripts\build.ps1` OK; native dist build ran a free Zen session (plain + shell tool) and the TUI palette (V29, V30). Not run: live Claude Code, Claude Agent, OpenAI turns; installed revive.

### User
Commands
- After `/prompt` or `/init`, your next messages no longer keep that command's rules, so editing works again.
- A background task or shell job that finishes later now continues under the command you are on, not the one you left.
Claude Code
- Switching a chat to Claude from another model starts right away instead of asking about a "lost" conversation that never existed.
- Claude no longer gets told to press continue or to avoid your own Claude Code skills.
- The `multiStepContinuation` option is gone; old configs still load.
Naming
- Chats are named with your provider's small model (or `agent.rename.model`) instead of free OpenCode Zen models you may not have.
Upstream
- oc is caught up with OpenCode 1.19.6: failed background requests no longer hang, very large image histories are trimmed, and terminal connect checks are stricter.
- Claude Agent models read "Claude Opus 5.5" and keep working when Claude Code renames them.

---

## 2026-12-09 (~16:32) - v0.2.423 hideActs - Launcher replaces a resident server on another session database - Claude Opus 5.5, low reasoning; Build

### Agent
- Meta: Claude Opus 5.5; low; Build; completed
- Version: 0.2.423 hideActs
- ERROR: wrong session list on `oc` launch. Cause: HKCU Run sign-in launcher `~\.local\state\opencode\startup\oc-opencode-46cabf423e5654c2-*.ps1` (written Oct 12, v0.2.162, before v0.2.307 moved oc to `oc.db`) sets `OPENCODE_DB=...\opencode.db`; the sign-in resident opened stock `opencode.db` and every launcher reused it. Revive restarts the resident without that env, so it showed `oc.db` until the next sign-in.
- Added `database` to `oc-server.json`: `serve.ts` records `Database.path()`; `markResidentRestart` preserves it.
- Added `resident.ts` launch action `replace-other-database` (after `refuse-other-build`): recorded database differs from launcher's `Database.path()` (case-insensitive on Windows) -> `stopOtherDatabaseServer` (`stopServer` `ifIdle`, `killTuis: false`), then spawn with the launcher's env. Busy server -> `CliError`, nothing stopped. Missing `database` (servers before v0.2.423, adopted servers) -> reuse as before.
- `sameDatabase` imports `@opencode-ai/core/database/database` dynamically, only when a record has `database`.
- Risk: `Startup.plan` still copies the enabling process's `OPENCODE_DB` into the immutable launcher by design; a stale launcher now costs one idle restart per sign-in until re-registered (toggle `serverStartAtLogin` off/on).
- Wiki `Install.md` (Running next to stock OpenCode): one sentence on the restart.
- Verification: `bun test test/config/oc.test.ts` 31 pass (new policy test); `bun run typecheck` exit 0. Isolated probe (temp XDG dirs, port 4196, source run): `oc server start` with `OPENCODE_DB=opencode.db` recorded opencode.db; plain `oc server start` stopped it (old pid gone) and spawned a new server recording `oc-local.db`; third launch reused it. Busy-refusal path not run live.

### User
Fix
- `oc` no longer shows another database's sessions when the background server was started with a different `OPENCODE_DB`, such as by a sign-in startup entry from an older oc; it restarts the idle server on your own database, or tells you when that server is busy.

---

## 2026-12-09 (~16:21) - v0.2.422 walgreensMeatballs - Global Claude skills: direct children only - Claude Opus 5.5, default reasoning; Build

### Agent
- Meta: Claude Opus 5.5; default reasoning; Build; completed
- Version: 0.2.422 walgreensMeatballs (same session as the toggle entry below; no second bump)
- Changed `skill/index.ts` `discoverRoots`: global `~/.claude` root uses `CLAUDE_GLOBAL_SKILL_PATTERN` `skills/*/SKILL.md`, no `dot`, matching Claude Code; drops its claude.ai copies (`synced/<account>_<org>/`, `.trash/`, `synced/<id>/.staging`). Project `.claude` and all `.agents` roots keep `skills/**/SKILL.md` with `dot: true`.
- Note: upstream `dot: true` is a leftover from ae67f43ff0 / abc7eed92b (glob once started outside `.claude`); upstream docs `skills.mdx` already promise `*/SKILL.md`.
- Kept `dot: true` on other external roots: user chose to leave out the hidden-folder skip there (no hidden dirs in `~/.agents/skills` on this PC; Codex skips them). Revisit if one appears.
- Second opinion (Opus 5.5 subagent, xhigh) agreed; it reported `synced/` and `.trash/` are written by Claude Code with a claude.ai login, not only the desktop app (unverified).
- Verification: `test/skill/skill.test.ts` 23 pass (fixture home now has `synced` and `.trash` skills that never load); scratch probe showed old pattern matched 3 fixture files, new matched 1; tsgo clean; `.scripts\build.ps1` OK; dist `debug skill` with `claude_code` on and agents off: 23 `~/.claude` skills (was 37).

### User
Skills
- With **Claude Code skills** on, oc now loads only your own skills from `~/.claude/skills`, not Claude's synced or trashed copies of its claude.ai skills.

---

## 2026-12-09 (~16:10) - v0.2.422 walgreensMeatballs - Per-harness toggles for other harnesses' skill folders - Claude Opus 5.5, default reasoning; Build

### Agent
- Meta: Claude Opus 5.5; default reasoning; Build; completed
- Version: 0.2.422 walgreensMeatballs
- Added `skills.claude_code` (default false) and `skills.agents` (default true) to `core/src/v1/config/skills.ts`; regenerated legacy SDK (`types.gen.ts` only real diff).
- Changed `skill/index.ts` `discoverRoots`: global `~/.claude` / `~/.agents` roots gated by those keys; env flags still win; project walk-up roots unchanged.
- Fixed walk-up reaching home (non-git folder under home) re-adding `~/.claude` / `~/.agents` as project roots: filtered with `path.relative(global.home, dirname) !== ""` (case-insensitive on Windows).
- Added oc palette entries `oc.skills_claude_code` / `oc.skills_agents` (Tools, `ocCommands.tsx`, ranked in `command-palette.tsx`): `global.config.update` -> instance dispose -> discovery reruns, so no restart.
- Default choice: Claude off because `~/.claude/skills` (scanned with `dot: true`) includes Claude desktop app `synced`/`.staging`/`.trash` skills needing Claude-only tools, and Claude chats already load that folder natively; `.agents` is the cross-harness folder, kept on like upstream.
- Note: `Global.home` is fixed at layer build; `withHome` (OPENCODE_TEST_HOME) does not move it. New tests use `Global.layerWith({ home })`. Old `~/.claude`/`~/.agents` global tests pass only via the walk-up from home==project.
- Updated docs: built-in `customize-opencode.md`, README behavior list, FORK.md row, wiki `Agents-and-Skills.md`.
- Verification: `test/skill` + `test/config` 381 pass; tsgo typecheck opencode + tui clean; `.scripts\build.ps1` OK; dist `opencode debug skill` per combination (default 0 claude/24 agents, on/on 14/24, on/off 37/0, off/on 0/24, off/off 0/0, from a project `opencode.json`); pane probe (`openPane`, isolated home) toggled both entries in a running TUI and the `/probe` slash menu changed each time; `opencode.jsonc` saved `{claude_code: true, agents: false}`. Probe deleted.
- Not run: regression test against old code in a temp copy; the installed oc (needs user install).

### User
Skills
- oc palette (`ctrl+o`) has **Claude Code skills** and **Codex / Agents skills** switches that turn loading of `~/.claude/skills` and `~/.agents/skills` on or off, and the change applies right away.
- Claude Code's global skills folder is now off by default; `~/.agents/skills` stays on, and a project's own `.claude/skills` and `.agents/skills` folders always load.

---

## 2026-12-07 (~18:18) - v0.2.421 nachoGoober - agentPush -Quick for docs-only pushes - Claude Opus 5.5, default reasoning; Build

### Agent
- Meta: Claude Opus 5.5; default reasoning; Build; completed
- Version: 0.2.421 nachoGoober
- Added `-Quick` to `.scripts/agentPush.ps1`: when every path changed since `@{u}` (diff plus untracked) is `*.md`, `.gitignore`, `.gitattributes`, `LICENSE` or `.github/FUNDING.yml`, it skips build notes, tag, version check, prePush and wiki; line 1 plain (72 chars, ASCII), body optional; runs only `push.ps1`. Anything else stops with "not a quick push". Same change in ciaGoober, musicApp, brownNote, pwsh72exe, updatePwsh, JFFZ; harness `agent-push` skill gained a "Quick push" section.
- Moved checkpoint fold, script loop and report into `invokePushScripts` (shared by full and quick paths); wiki push stays after the full path only.
- Documented `-Quick` in `docs/dev/commitMessage.md`.
- Kept: oc bumps on every code change (user 2026-12-07: oc is a custom case), so this script change bumped 0.2.420 -> 0.2.421.
- Verification: ciaGoober copy probed in a throwaway clone with a local bare remote (README quick push landed with a plain subject; non-doc file and 80-char subject refused; checkpoint folded). Here: `-Context -Quick` refused this script change; `-Context` unchanged.

### User
Agent push
- Agent pushes of docs-only edits can use a quick mode: a plain commit message, no version line, no build, no wiki push.

---

## 2026-12-07 (~15:34) - v0.2.420 rebeccaObv - Modular agentPush steps - Claude Opus 5.5, medium; Build

### Agent
- Meta: Claude Opus 5.5; medium; Build; completed
- Version: 0.2.420
- Added `.scripts/agentPush.json` (buildNotes path, subjectRules doc, version, tags, tests, wiki `../oc.wiki`). `agentPush.ps1` reads it: `-Context` prints `steps: buildNotes, tag, message, tests, push, wiki` and the wiki path; `-Tags`/`-SetTag` refuse when tags are off; the version check runs only when `version` is on; the build-notes diff uses the configured path.
- Added checkpoint handling (harness core "Local commits"): unpushed commits all `checkpoint:` are folded with `git reset --soft @{u}` before prePush; any other unpushed commit is an `ACTION` in `-Context` and a refusal in push mode.
- Moved the wiki push into the script (`pushWiki`: commit if dirty, `pull --rebase`, push). A rebase conflict stops with the unmerged files; `-Wiki` continues the rebase and finishes the push.
- Updated `docs/dev/commitMessage.md` agentPush line. The harness `agent-push` skill was rewritten around the `steps:` line (no push.ps1 fallback).
- Verification: real repo `-Context` prints the steps and wiki lines; `-Tags` prints 10. Scratch clones with local bare remotes (deleted): checkpoint NOTE, non-checkpoint ACTION; push mode folded a checkpoint (changes staged, nothing ahead) before prePush failed on the missing node_modules; `-Wiki` pushed a wiki change; a conflicting remote wiki edit stopped the push with `Home.md` unmerged, and after a hand merge `-Wiki` pushed with both edits kept. Not run: a full oc push ending in the wiki step (next real agent-push).

### User
Scripts
- The agent push script now reads which steps this repo has from `.scripts/agentPush.json` and only shows those.
- Agent checkpoint commits are folded into the next push, other unpushed commits stop it, and the script pushes the wiki itself.

---

## 2026-12-07 (~14:47) - v0.2.419 overKarate - Clear error for a folder in plugin config - Claude Opus 5.5, medium; Build

### Agent
- Meta: Claude Opus 5.5; medium; Build; completed
- Version: 0.2.419 (same session as the Cursor removal; no second bump)
- Fixed `plugin/index.ts` install-stage error for local path specs: it printed `Failed to install plugin file:///...@: ...` (`parsePluginSpecifier` on a path); file specs now get `Failed to load plugin <spec>: ...`. npm specs unchanged. Upstream has the same message.
- Changed `plugin/shared.ts` `resolvePathPluginTarget` error to add "List each plugin file instead; files in a plugin or plugins folder of a config directory load automatically." Kept the "missing package.json or index file" substring: `loader.ts` `isRetryableResolveError` matches it.
- Verification: probe (deleted) through `Plugin.Service` with `plugin: [<folder of .ts files>]` captured the published `Session.Event.Error`: new message, no "Failed to install plugin". Before the fix a resolve probe showed the garbled form for a bare path, a trailing-separator path, and a file URL. `bun run typecheck` 0 errors; `test/plugin/loader-shared.test.ts` + `install.test.ts` 49 pass, 0 fail.

### User
Plugins
- Listing a folder under `"plugin"` now shows a readable error that says to list plugin files instead, and that files in a `plugins` folder load on their own.

---

## 2026-12-07 (~14:41) - v0.2.419 overKarate - Remove Cursor support - Claude Opus 5.5, medium; Build

### Agent
- Meta: Claude Opus 5.5; medium; Build (4 parallel sub-agents + review); completed, live unverified
- Version: 0.2.419
- Removed: Cursor provider (`opencode/src/provider/cursor/**`, `provider/cursor.ts`, `plugin/cursor.ts`), pricing scripts, `packages/cursor-runtime` relay, `protobufjs` dep (bun.lock regenerated), and all Cursor tests/fixtures.
- Removed: Cursor branches in `serve.ts` (stopCursorProxy), `session/llm.ts`, `llm/request.ts` (+ the `compactionBoundary` field, only Cursor read it), `prompt.ts`, `sideQuestion.ts`, `subagent-permissions.ts` (mark/takeReadonlySubagentCall), `tool/task.ts`, `cli/killall.ts` (no longer stops Cursor), `script/build.ts`.
- Kept: `config.ts` `isFoldedPlugin` Cursor plugin matches, so old configs still skip those plugins. Added `_RETIRED_PROVIDER_NPM` in `provider/provider.ts`: a provider entry with npm `@opencode-ai/cursor` or `cursor-opencode-provider` fails with "Cursor support was removed from oc..." instead of `Npm.add` downloading it.
- Removed (tui): `cursorDesktopUpdate.ts`, `sidebar-tools/cursorToken.ts`, `usage/cursor.ts`; Cursor rows in `dependencies.ts`, `thirdPartyUpdates.ts`, `cliUpdate.ts`, `sidebarUsage.tsx`, `usage/{providers,plans,fetch,layout,snapshot}.ts`, `settings.ts` migration, `contextLimit.tsx`; orphaned `extraMessages`, `noteKey`, `accountSource`, `"meter"` source, `launcherName`, `tokenPath`. `normalizeUsageProviders` drops a saved `"cursor"`.
- Removed: `cursor-runtime` from `.scripts/install.ps1`, `buildInstaller.ps1`, `.installer/oc.installer.iss`; the `providers` category from `test.ps1`/`posix/test.sh`; `testRunner.tests.ps1` fixture now `schema`. Added: `install.ps1` `$obsoleteFolders` and `.iss` `[InstallDelete]` remove an old `{app}\cursor-runtime`. `/revive` installs (`config/revive.ts`) do not remove it.
- Kept (stock OpenCode): `ide/index.ts` Cursor IDE detection, `/init` `.cursor/rules` mention, "cursor" color theme, terminal cursor style.
- Docs: README, FORK, SCOPE (retired row), SCRIPTS, CONTRIBUTING, SECURITY, `docs/dev/v0.3.0.md` (historical note), `vmAcceptance.md`, bug template, `oc-companion` skill; wiki `Cursor.md` deleted, 11 pages edited. Also docs/dev review: `testing.md` gained the committed-test bar and failing-test verdict table; retired reviveFasterPlan, reviveSkipBuildPlan, shellBenchPlan (pending revive live checks moved into FORK.md's revive row).
- Risk: deleting the Cursor task test removed the only test that a writable subagent can't be resumed read-only; the check in `task.ts` remains untested.
- Verification: `bun run typecheck` in opencode and tui: 0 errors. Edited test files: opencode 838 pass/0 fail (13 files) + btw 1 pass; tui 138 pass/0 fail (6 files); reran killall/task/instruction (62 pass) and sidebarTools/cliUpdate (78 pass). Probe (deleted): both retired npm names give `ProviderInitError` with the new message. `install.ps1` parses; its folder-removal lines removed a fake `cursor-runtime` and kept `oc.exe` in a temp dir; `testRunner.tests.ps1` passed; `test.ps1 -List` lists categories. Not run: a real install, the `.iss` compile, the TUI sidebar/update menu live.

### User
Providers
- Cursor is no longer supported: its models, sign-in, and helper process are gone.
- A config that still lists the Cursor provider shows an error telling you to remove it.
Sidebar and updates
- The usage section and update menu no longer show Cursor, and the setup companion no longer offers Cursor installs.
- `/killall` no longer closes Cursor.
Install
- Installing removes the old `cursor-runtime` folder next to oc.

---

## 2026-12-07 (~02:13) - v0.2.418 ratSandwiches - @ imports in instruction files - Claude Opus 5.5, medium; Build

### Agent
- Meta: Claude Opus 5.5; medium; Build; completed
- Version: 0.2.418 ratSandwiches
- Added `withImports` in `packages/opencode/src/session/instruction.ts`: a line that is only `@path` is replaced by that file's text, like Claude Code's CLAUDE.md. Paths: `~/`, relative to the importing file, or absolute. Depth limit 5 (`MAX_IMPORT_DEPTH`), cycles safe, lines inside code fences ignored, a missing file leaves its line as written.
- Changed `render`: reads files concurrently, expands one at a time with a shared `seen` set (pathKeys), so a file imported by several instruction files, or both listed and imported, arrives once, with the first file in load order.
- Changed `claudeCode`: passes the CLI-loaded set (`~/.claude/CLAUDE.md`, its imports, project AGENTS/CLAUDE) as `delivered`, so imports of those files are dropped for `claude-code/*` models.
- Changed `base` and `resolve` (nested AGENTS.md on read) to expand imports too; `resolve` skips imports of system files.
- Added `_LOCAL_DIR` in `packages/core/src/util/ocItems.ts`: a config root's `local/` folder is machine-only. `collect` never reads it (not in `_FILE_DIRS`, unchanged); `assertSafe` now refuses any files item writing under `local/`, so sync and `.ocpack` import can't carry one machine's files to another. Used for `~/.config/opencode/local/machine.md`, which each machine's shared AGENTS.md imports. FORK.md sync row and wiki `Configuration.md` updated.
- Added test `local/ is never collected and apply refuses to write into it` (`core/test/util/ocItems.test.ts`): guards the machine-only contract.
- Why: user's harness rules repo (`~/Documents/GitHub/harness`) feeds every harness through `@` import lists; global `~/.config/opencode/AGENTS.md` is now 4 imports and `opencode.jsonc` `instructions` is empty (user config, not shipped).
- Verification: throwaway probe 3/3 (expansion incl. cycle, missing and fenced lines kept, listed+imported once, claudeCode drops CLI imports), deleted. `test/session/instruction.test.ts` 10/10. Typecheck clean. Live after `/revive`: `oc run` GPT 6.1 saw core and oc sections with no raw `@` lines; Claude Haiku 5.5 saw the core once plus `oc-claude.md` and the Claude adapter. Nested import through `local/machine.md`: GPT 6.1 and Claude Haiku in oc, and the Claude CLI, see only the Windows machine file. `ocItems.test.ts` 13 pass / 4 skip (Windows), core typecheck clean; the local guard is not live until the next `/revive`.

### User
Instructions
- Instruction files (global or project AGENTS.md, config instructions) can now pull in other files with a line like `@~/path/to/rules.md`, the same way Claude Code's CLAUDE.md does.
- A file pulled in from more than one place is only sent to the model once.
Sync
- The `~/.config/opencode/local` folder now belongs to one machine: settings sync and import never copy it or write into it.

---

## 2026-12-03 (~09:08) - v0.2.417 serviceHorse - Drop stale syncFreeSubs comment - Claude Opus 5.5, low; Agent

### Agent
- Meta: Claude Opus 5.5; low; Agent; completed
- Version: 0.2.417 serviceHorse
- Fixed comment above `flow()` in `packages/opencode/src/agent/subagentFile.ts`: no longer names `syncFreeSubs.ps1`. Comment only; no behavior change.
- Context: user removed the free Zen subagent feature from user config (scheduled task `oc syncFreeSubs`, `syncFreeSubs.ps1`, `agents/sub/free.md`, `/free`, `/syncFree`); see `C:\Users\Foster\buildNotes.md`. Hardcoded free models in `agent/agent.ts` (rename) and `session/titleGen.ts` (fallback) are unrelated and kept.
- Verification: none needed for a comment; not built.

### User
Cleanup
- Removed an outdated code comment that mentioned the deleted free-subagent sync script; no UI change.

---

## 2026-11-25 (~05:40) - v0.2.416 flippyMega - OpenCode deals from @opencode posts - Claude Opus 5.5, Thinking; Implementation

### Agent
- Meta: Claude Opus 5.5; Thinking; Implementation; completed
- Version: 0.2.416 flippyMega
- Why: Zen tracker missed HungerG and "Gimme Kimi Phase 1"; both are Go promos announced only on https://x.com/opencode, never on the Zen pricing page. User's original goal was the X feed.
- Moved `src/packages/tui/src/zenDeals.tsx` -> `opencodeDeals.tsx` (git mv). Palette `oc.zen_deals` "Zen deals" `/zenDeals` -> `oc.opencode_deals` "OpenCode deals" `/deals`; `app.tsx` `createDealsCommand`, `command-palette.tsx` rank updated. State file now `Global.Path.state/opencode-deals.json` (old `zen-deals.json` left in place, unused).
- Added X sources (keyless): `https://api.fxtwitter.com/2/profile/opencode/statuses` (recent ~19 posts, no pinned post; once returned 200 with empty results) + `https://syndication.twitter.com/srv/timeline-profile/screen-name/opencode` `__NEXT_DATA__` (pinned post first, rest stale 2025 popular posts). Rejected: xcancel (451 suspended), nitter.net (410), rsshub.app (404), paid X API.
- Added `parseFxPosts`, `parseEmbedPosts`, `postDeal` (author opencode, not reply/repost, `_DEAL_WORDS` regex), `mergeDeals` (posts accumulate across checks, cut at 30 days; failed Zen read keeps saved Zen deals), `diffDeals` (only Zen deals "end"). `checkDeals` uses `Promise.allSettled`; throws only when all 3 sources fail; returns `failed` names.
- Changed dialog: `DialogAlert` text -> `DialogSelect` grouped "@opencode" (title = first post line, date, body as wrapped details) and "Zen pricing"; select opens the post / pricing page via `openLink` (dialog stays open). Partial source failure -> warning toast "Not read: ...".
- Risk: fxtwitter + syndication are unofficial; keyword filter lets chatty posts through (GTA6 contest "free" post shows). `ponytail:` comments name upgrades (paid X API, classifier).
- Verification: tui `bun run typecheck` exit 0. Live probe (temp script importing the module, deleted): seed 0/0 with 8 X deal posts (Gimme Kimi pinned, HungerG, GLM 60% off, Hy4 flash, GLM phases) + 19 Zen deals; rerun 0/0; fake prior state -> added Gimme Kimi + GLM 5.3, ended Old Promo; Zen undefined keeps saved Zen deals; garbage HTML -> undefined / 0 posts. TUI not launched.

### User
OpenCode deals
- The "Zen deals" entry is now "OpenCode deals" (`/deals`) and also reads the deal posts from @opencode on X, so Go promos like HungerG and Gimme Kimi show up without visiting X.
- The page lists recent deal posts (last 30 days) with their date and full text, then the Zen pricing discounts; selecting a row opens that post or the pricing page.
- New deal posts and Zen discount changes still pop a toast during the hourly check.

---

## 2026-11-25 (~03:20) - v0.2.415 outrageousLuggage - Zen deals tracker - Claude Opus 5.5, Thinking; Implementation

### Agent
- Meta: Claude Opus 5.5; Thinking; Implementation (after /spit + /second-opinion); completed
- Version: 0.2.415 outrageousLuggage (first agent-push rejected: origin had v0.2.413 decemberHerbie + v0.2.414 dirtySpecial; local commit undone, pulled, work restored on top, then bumped)
- Added `src/packages/tui/src/zenDeals.tsx`: `parseZenDeals` scrapes https://opencode.ai/docs/console/models/ (target of /docs/zen redirect): `<td>Name (N% off)</td>`, `<strong>A, B, and C:</strong> The N% discount applies through <date>.`, `<li>Name is ... for a limited time`. Returns undefined when the `aria-label="Console model pricing"` table is missing (layout change != all deals ended).
- Added `diffZenDeals` (key name+detail; changed % or end date = new; name gone = ended) and `checkZenDeals` (state `Global.Path.state/zen-deals.json`, tmp+rename write, first run seeds silently).
- Added `createZenDealsCommand`: background check 1 min after TUI start, then hourly (unref timers, onCleanup); toast "Zen deals" on changes, silent on failure. Palette `oc.zen_deals` "Zen deals", group Updates, `/zenDeals`: checks now, toasts changes, DialogAlert list; errors via `toast.error`.
- Wired in `app.tsx` (after `ocCommands.settings`) and ranked in `component/command-palette.tsx` `_COMMAND_RANK` Updates row.
- Kept TUI-side, not server: models.dev/Zen JSON have no promo flag (second opinion verified: GLM 5.3 60% off has no multiplier; date multipliers mixed with service_tier). Plan + panel reconciliation: `~/.config/opencode/plans/2026-11-25-zenDealsTracker.md`.
- Skipped: 3-day end-date reminder, cross-window lock (ponytail comment), X/Twitter source.
- Risk: scraper breaks if the docs HTML changes; background checks then fail quietly, running the palette entry shows "layout changed".
- Verification: `bun run typecheck` in tui exit 0. Live probe (pure functions copied to temp, deleted): 19 deals (8 discounts incl. Gemini end dates, 11 free) matching the page; seed 0/0; rerun 0/0; fake prior state -> added GLM 5.3 + Mistral Large 4, ended Old Promo; garbage HTML -> undefined. TUI not launched.
- Note: the two entries below (slash answers, cua_observe) were this PC's uncommitted v0.2.413-era work; also restored on top of origin. Mirror ENOTSUP fix and subagent dispatch hint were already in origin (identical).
- Verification (after merge onto origin): opencode + tui typecheck exit 0; question + prompt + command tests 93 pass 0 fail; cua.test.ts 5 pass.
- ERROR: known test interaction: `prompt.test.ts` "@<agent>:<level> resolves to an agent part that keeps the level" fails only when run in one `bun test` process with `test/tool/cua.test.ts`; passes alone, in its file (84 pass), and on origin code. Not investigated.

### User
Zen deals
- oc now checks OpenCode Zen's pricing page hourly and shows a toast when a model becomes free or discounted for a limited time, or when a deal ends.
- New palette entry "Zen deals" (Updates group, also `/zenDeals`) checks right away and lists every current deal with its end date when the page gives one.

---

## 2026-11-24 (~23:23) - v0.2.413 tenaciousZstzstzstzstzstztsztsztstzstzstztsztsztstzstzstztsztststssztsztsztsztstzstztszst - slash commands as question answers - Claude Opus 5.5, Thinking; Implementation

### Agent
- Meta: Claude Opus 5.5; Thinking; Implementation; completed
- Version: 0.2.413 tenaciousZstzstzstzstzstztsztsztstzstzstztsztsztstzstzstztsztststssztsztsztsztstzstztszst (already bumped by uncommitted work from an earlier session; not bumped again)
- Added `expand` in `tool/question.ts`: an answer `/name args` (name or alias via `Command.get`/`list`) is replaced in the tool output by `<answer> (the /name command; follow its instructions once, for this answer only:\n<body>\n)`. `metadata.answers` and the Replied event keep the raw text. No `commandHeader`, so the command never becomes the active mode.
- Refused (answer kept, plus "needs its own turn; ask the user to send it from the prompt"): subtask, agent, model, permission, toolHost, pushSession, or a filled body with `` !`...` `` shell output. Unknown names and non-command text pass through unchanged.
- Kept the expansion inside the quoted answer value with no quote after it: Cursor's `parseAnswerSegments` (`provider/cursor/protocol/askQuestion.ts`) reads answers back out of this output, so a block appended after the summary sentence would be lost or break the last segment.
- Moved the argument filling (`$1..$n`, `$ARGUMENTS`, appending) from `SessionPrompt.commandTemplate` into `Command.fill` (`command/index.ts`) with its regexes; `commandTemplate` calls it and still does shell substitution itself.
- Kept: a restored question (TUI `questionAnswerText` -> `promptAsync`) sends the command as plain text, not expanded.
- Added `Command.node` to the `test/tool/question.test.ts` layer group (QuestionTool now requires `Command.Service`; the registry already provides it).
- Wiki: `Sessions.md` Questions section describes command answers.
- Verification: throwaway probe (real QuestionTool + Question.reply, config commands) covered plain expansion, `$1`/`$2` args, alias, subtask refusal, shell refusal, unknown command, plain text, and raw metadata; it also expanded the user's real global `/reExplain` command. Probe removed. `bun test test/tool/question.test.ts test/session/prompt.test.ts test/command`: 91 pass, 0 fail. `tsc --noEmit` on packages/opencode: exit 0. A live run with a model was not checked.

### User
Questions
- You can answer an agent's question by typing a slash command such as `/reExplain`, and the agent follows that command's instructions once for that answer.
- Commands that need their own turn (subagent, a different agent or model, special permissions, shell output) are not run from an answer; the agent asks you to send them from the prompt.

---

## 2026-11-24 (~22:50) - v0.2.413 - cua_observe gets a longer tree-read budget - Claude Opus 5.5, Thinking; Debug

### Agent
- Meta: Claude Opus 5.5; Thinking; Debug (from a musicApp /agentTest); completed, live unverified in oc (needs /revive)
- Version: 0.2.413
- Fixed `CuaObserveTool` (`src/packages/opencode/src/tool/cua.ts`): never passed `timeout_ms`, so cua-driver's 1000 ms default applied and every read of musicApp's main WPF window returned 0 elements ("UIA provider did not answer"); agentTester fell back to pixels + Alt+F4. Added optional `timeout_ms` param, default `OBSERVE_TIMEOUT_MS` 5000.
- Verification: `bun test test/tool/cua.test.ts` 5 pass. Same read via `cua_raw get_window_state timeout_ms 4000` returned the full tree (btnMiniPlayer etc.). Live cua_observe check after /revive not run.

### User
Agent testing
- GUI tests can now read big app windows (like musicApp's album grid) instead of seeing an empty window and falling back to clicking by pixel.

---

## 2026-11-24 (~05:09) - v0.2.414 dirtySpecial - Close swarm shortcuts: reminder fixtures, deleted-delivery retry loop, cancel re-apply after crash - Claude Opus 5.5, default; Build

### Agent
- Meta: Claude Opus 5.5; default; Build (/swarm round 4); completed
- Version: 0.2.414 (no bump: already bumped this session, uncommitted)
- Changed `cursor/protocol/editRemap.ts` rejectEchoedReadReminder: a block counts only when `Instructions from:` names an existing absolute AGENTS.md/CLAUDE.md/CONTEXT.md (`emittedByRead`; text not compared, the file may change after the read), so new files quoting a made-up reminder stay writable. Patch sections split only at Add/Update/Delete File headers and End Patch (`*** Move to:`/`*** End of File` stay inside). Removed the shortcut comment.
- Fixed `session/scheduledResume.ts` fireEntry: session `metadata.scheduledDeliveries` containing the entry id (written by `ScheduledDelivery.admit`) counts as delivered; a deleted resume message no longer retries forever. Removed the shortcut comment.
- Fixed cancel markers: the write that applies markers lists them in `State.consumedCancels` (optional, sanitized); `pendingCancels` skips listed names; each consume deletes every listed marker still on disk (retries failed deletes) and prunes gone names. A crash or locked file between write and delete can no longer re-apply a cancel and drop a newer schedule. Removed the shortcut comment.
- Risk: an older oc build writing the shared state drops `consumedCancels` (oc/native are one compile; only during a revive overlap).
- Kept (review rejected): withLock stale takeover with a hung >30 s holder (pre-existing; roast); memory-only cancel fallback (pre-existing); contrived multi-hunk/Move patch shapes (fail safe).
- Added tests: scheduledResume (receipt counts as fired; applied marker not re-applied - fails with the filter disabled), readReminder (made-up path writable, edited AGENTS.md still refused, Move to section).
- Verification: cursor/* + scheduledResume + scheduledDelivery + streamWriter 169 pass 0 fail; typecheck clean; probe: failed-delete retry deletes leftover and new markers.

### User
Fixes
- Cursor can again create files that quote a made-up AGENTS.md reminder (test fixtures, docs), while echoes of real ones stay blocked.
- A scheduled auto-resume whose message you deleted after it was sent no longer keeps retrying in the background.
- A crash at the wrong moment can no longer make an old cancel wipe a newer auto-resume.

---

## 2026-11-24 (~04:43) - v0.2.414 dirtySpecial - Swarm round 3: resume queue race, read-terminator race, reminder echo after live Cursor check, editSafety test - Claude Opus 5.5, default; Build

### Agent
- Meta: Claude Opus 5.5; default; Build (/swarm round 3); completed (live Cursor recheck passed after /revive)
- Version: 0.2.414 (no bump: already bumped this session, uncommitted)
- Fixed `session/scheduledResume.ts` fireEntry: delivery check re-reads `queue.snapshot` inside `ScheduledDelivery.admit`, so a prompt queued after the early check goes first; `skipped` -> `store.retry` (next fire's message check counts an already-delivered one). shortcut comment: recorded-then-deleted delivery keeps retrying with backoff.
- Fixed `scheduledResume.ts` write(): removes pid tmp file on write/rename failure; cleanup error never masks the real one.
- Fixed `cursor/protocol/readResult.ts` restoreCompleteReadTerminator: restores only while the file still equals the content read (size fast path; BOM-stripped, CR/CRLF-normalized compare; truncated-line reads trust the tail; grown files not read).
- Fixed `cursor/protocol/editRemap.ts` rejectEchoedReadReminder: ERROR (live): on the running build a Cursor grok-4.7 model pasted a read back plus `done`; the end-anchored guard missed it, oc remapped the write into an edit, and the reminder landed in the file. Guard now matches the block anywhere, checks every block, covers write content, edit newString, Add/Update File `+` lines, indented headers; exception only when the file already contains the block. shortcut comment: a new file meant to hold such a block is refused.
- Changed `claude-code/streamWriter.ts` close(): rethrows non-TypeError (double close/cancel still tolerated).
- Fixed test `cursor/editSafety.test.ts` ~/file: Bun os.homedir() ignores runtime HOME changes; case now runs in a child bun with HOME/USERPROFILE preset and a unique file name. Removed the Known failure noted in the previous entry.
- Kept: scheduledResume `withLock` (core Flock is async, store is sync); Steering `writtenIds` (guards a re-admitted written steer); `readFileSize` 0 on error (proto3 has no unknown).
- Verification: cursor/* + scheduledResume + scheduledDelivery + streamWriter 167 pass 0 fail; steering + accountPool + fakeModel 93 pass 0 fail; typecheck clean. Live: two real processes on one state file - timed-out cancel honored by the other process (PASS). Replaying the live model's exact write through the new guard: refused.
- Verification (live, after /revive): Cursor grok-4.7 echo attempt refused with the new message, file unchanged; a normal rewrite under the same nested AGENTS.md wrote `alpha/beta/done` with no reminder.
- TODO: readReminder tests call the guard directly; pump wiring not covered by a test.

### User
Fixes
- A scheduled auto-resume no longer jumps ahead of a prompt you queued at the same moment.
- Cursor models no longer get a wrong trailing newline when a file changed right after they read it.
- Cursor models can no longer copy folder AGENTS.md instructions into a file, even when they add more text after them or use an edit instead of a full rewrite.

---

## 2026-11-24 (~04:16) - v0.2.414 dirtySpecial - Swarm fixes: overlapping steers, cross-process resume cancel, AGENTS reminder echo, 11 smaller bugs - Claude Opus 5.5, default; Build

### Agent
- Meta: Claude Opus 5.5; default; Build (/swarm); completed, live unverified
- Version: 0.2.414 (no second bump: already bumped this session, uncommitted)
- Note: /swarm with general-hungerg + general-glm-5.3-flash:low (hunt/verify/review, read-only), general-gpt-6.2-sol:low second opinion; main agent wrote all code. Ledger: `~/.config/opencode/plans/2026-11-24-swarm-oc.md`.
- Fixed `claude-code/streamWriter.ts`: `hold(messageID)` keeps one boundary per read steer; `splitAt` releases in order up to the first unsaved receipt. Overlapping steers no longer parent the answer to whichever receipt saved first. `steering.ts`/`turnStream.ts` pass the id.
- Fixed `steering.ts` retract failure: restores at old index; `cleared` generation (bumped by `clear()`) stops restoring a steer an account switch cleared (switchTo is reset before `clear()`, so `switching()` could not guard it). `retire()` catches `deleteActiveProcessAndWait` rejection.
- Fixed `session/scheduledResume.ts` cross-process cancel: timed-out cancels are unique marker files `<file>.cancel/<sessionID>.<uuid>` (memory fallback when the write fails; rm errors ignored); takeDue/requestResume/cancelSession consume only observed markers after `write`; `owns()` false while one is pending; disabled poll consumes them. Risk: crash between write and marker delete re-applies the cancel (shortcut comment).
- Changed `requestResume`: throws on lock timeout (null still = disabled/invalid/capped). `turnStream.ts` `maybeScheduleResume` catches and logs, so `finish()`/`failTurn()` cleanup always runs.
- Fixed corrupt resume state backup: different later corruption -> `.corrupt.<hash>`; repeats are no-ops; message names the real copy.
- Fixed Cursor: `rejectEchoedReadReminder` (`editRemap.ts`, called in `pump.ts` even after complete reads) refuses a write/Add File body ending in the nested AGENTS.md `<system-reminder>` block, per file, LF-normalized, unless the file on disk already ends with it. `readResult.ts`: offset-only reads cut by the default limit get the partial-read notice; files ending in a blank line keep their final newline. `execResult.ts`: >2000 search paths report `client_truncated`/real total; backslashes kept on POSIX; task answer taken to the last closing tag. `editRemap.ts` `previousLineStart` negative index.
- Added tests: streamWriter (2, fail without fix), scheduledResume cross-instance cancel (fails without fix), readReminder echo guard.
- Verification: streamWriter + scheduledResume + scheduledDelivery + cursor/*: 165 pass, 1 fail; steering.test.ts + accountPool.test.ts (fake model): 64 pass; typecheck clean. Probes: corrupt backup naming, terminator/notice cases.
- ERROR: pre-existing `test/provider/cursor/editSafety.test.ts` "an edit read of ~/file resolves to the home file, not an empty workspace file" fails on macOS with this session's Cursor changes stashed too; not investigated.
- MISTAKE: one test edit used an inline python write instead of Edit; ASCII only, no damage. Use file tools for project files.
- TODO (left): scheduledResume stale queue snapshot (:523), readResult terminator TOCTOU, tmp file leak; roast items (withLock vs core Flock, streamWriter close() swallow).

### User
Fixes
- When you send two messages while Claude is working, Claude's answer now lands under the right message.
- Cancelling a session now also stops its scheduled auto-resume in the other oc window (oc and native opencode), even if the cancel had to wait.
- A failure to save an auto-resume no longer breaks the end of a Claude turn.
- Cursor models can no longer copy folder AGENTS.md instructions into a file when rewriting it.
- Cursor reads that stop early now say so, and files ending in a blank line keep it.
- Smaller Cursor fixes: very large search results say they were cut off, file names with backslashes on Mac/Linux stay intact, and subagent answers are no longer cut short.

---

## 2026-11-24 (~03:22) - v0.2.414 dirtySpecial - Fix 8 bugs from the v0.2.411 swarm review: API spend, read-only attachments, revive, Cursor agents, updaters, dialogs - Claude Opus 5.5, default; Build

### Agent
- Meta: Claude Opus 5.5; default; Build; completed, live unverified
- Version: 0.2.414
- Note: work done by `general-hungerg` (opencode-go/hungerg-free) swarm: 19 read-only hunts of a7dde0c310, 10 verifiers, 8 fixers, 4 reviewers, 4 follow-ups. Unfixed confirmed findings list: `~/.config/opencode/plans/2026-11-24-hungerg-swarm.md`.
- Fixed `ClaudeAccount` schema (`server/routes/instance/httpapi/groups/session.ts`): added optional `spentTodayUsd`/`spentMonthUsd`; HttpApi encode stripped them so sidebar API spend always showed $0.00. Regenerated `sdk/js/src/v2/gen/types.gen.ts` (+6 lines). openapi.json left to prePush.
- Fixed `turnStream.ts` onResult: advance cost baseline (`turnCostFromTotal`) before `runPendingSwitch`, so pool segment is not billed as API spend after pool->API rollover.
- Fixed `session/prompt.ts` read-only children: non-text file parts now authorized via `execRead` before bytes are read; `refuseInReadonly` moved to `handleSubtask` entry (direct subtask parts). Per-prompt `input.tools` merge moved before `createUserMessage` so attachment auth sees `read: false`. Risk: a non-admitted scheduled delivery carrying `tools` now still persists its tool flags (deliveries do not send `tools` today).
- Fixed `reviveHost.ts` downloadSource: origin check compares owner/repo via `parseGitHubRemote`; SSH clones of oc accepted, forks/non-GitHub still rejected.
- Fixed `core/util/reviveResume.ts` claim: own ready chain stops the scan (`{ own, body }` result) instead of falling through to an older failed chain.
- Fixed `cursor/context/agents.ts`: reuses host `ConfigAgent.scanFile` (now exported, `config/agent.ts`) so `agents:` maps expand per key, prompts match host (frontmatter prompt + `{file:}` + body), invalid/disabled entries omitted, leveled agents advertised as `<agent>:<level>`.
- Fixed `weztermUpdate.ts`/`macAppUpdate.ts`: no-op installs return `upToDate: true`; UI stopped claiming "updated".
- Fixed `tui/ocCommands.tsx`: awaited settings saves (home folder/sort, user folder, default subagent, server_startup, Jev key set/remove) clear only their own still-open dialog.
- Added regression tests: httpapi-session, accountPool, prompt, revive, reviveResume, contextSecurity, weztermUpdate, macAppUpdate, new `tui/test/cli/tui/ocCommands.test.tsx`; each failed before its fix per agent runs.
- Verification: reran all touched files: opencode 212 pass/12 skip/0 fail, tui 9 pass, core 5 pass; typecheck clean in opencode, tui, core. Live unverified: sidebar spend row after a real API turn, Cursor dispatch with leveled agents, revive download into SSH clone, updater UI.

### User
Fixes
- The sidebar's Claude API spend row now shows real spend instead of always $0.00.
- Usage from a regular Claude account is no longer counted as API credit spend when a turn rolls over to API credits.
- Read-only subagents can no longer read blocked files through PDF or image attachments, or start subagents through direct subtask requests.
- /revive's Download option now accepts an existing oc clone that uses an SSH remote.
- A finished revive chain no longer brings back an older failed chain's steps into the prompt.
- Cursor models now see your real subagent names from files that define several agents, including levels like `name:low`.
- WezTerm and Mac app updates no longer say "updated" when the app was already current.
- Closing a settings dialog before a slow save finishes no longer closes the next dialog you open.

---

## 2026-11-24 (~02:44) - v0.2.413 - Claude can handle subagent results one at a time; Mac Claude config matches Windows - Claude Opus 5.5, default; Debug

### Agent
- Meta: Claude Opus 5.5; default; Debug; completed, live unverified
- Version: 0.2.413
- Found: Mac vs Windows "waves vs rolling" subagent dispatch is model choice, not platform. Foreground `task_batch` blocks until every child ends; `background: true` items return at once and each result lands as its own `<task ... state="completed">` user message (Windows `ses_df87fa3bdffeMh00TlqjCW2jVL`: 79 bg tasks). Both machines run oc 0.2.413; Mac background tasks work (`ses_e2c388731ffe3zIpv72gA1Uqa2`, 24). Big Windows sessions also ran in waves.
- Changed `SUBAGENT_DISPATCH_HINT` (`provider/claude-code/prompts.ts`) and `TASK_BATCH_PROXY_NOTE` (`proxyToolDefs.ts`): large fan-outs or per-result work -> `background: true` on every batch item; foreground batch only for a few results needed together.
- Changed `~/.config/opencode/skills/foster/subagents/SKILL.md` Dispatch section to match; copied it to the Mac (LF). Mac copy was stale (Nov 20: Grok paragraph, `review-*`, Luna tiers).
- Fixed Mac `~/.claude2` and `~/.claude3`: symlinked `CLAUDE.md`, `commands`, `skills`, `plans`, `tasks` to `~/.claude` like Windows (created empty `~/.claude/plans` and `tasks`). Old per-account `skills` (Claude `synced` only) moved to `skills.bak-20261124`. Before this, oc's Mac Claude chats on those accounts loaded no global CLAUDE.md, principles, or Claude skills.
- Added `"outputStyle": "default"` to Mac `opencode.jsonc` `claudeSettings` (backup `/tmp/opencode.jsonc.bak-20261124`), matching Windows.
- Kept: Claude CLI 2.1.330 Mac vs 2.1.317 PC; settings.json differs only by platform hooks and theme; Mac `.claudeApi` has no plans/tasks links.
- TODO: add Claude Code settings, CLAUDE.md, and config sync (`~/.claude*` links, `settings.json`, `~/.config/opencode` skills and md) as an option in oc's settings sync (tailnet sync between machines, `tui/src/component/dialog-sync.tsx`), not mirror, so the Mac copies stop drifting.
- Verification: `test/provider/claude-code/subagentHint.test.ts` 28 pass. Mac links checked with `readlink` and `-e`; skill and `claudeSettings` diffed equal over ssh. Live check not run: a large fan-out in a new Claude chat after `/revive` (PC and Mac) should use background items.

### User
Subagents
- Claude in oc now dispatches big batches of subagents in the background and handles each result as it arrives, instead of waiting for the whole wave (after `/revive`).

Mac setup
- Claude chats on the Mac's extra Claude accounts now load your global CLAUDE.md, principles, Claude skills, and commands, same as on Windows.
- The Mac's subagents skill and Claude output style now match the PC.

---

## 2026-11-24 (~02:17) - v0.2.413 decemberHerbie - /revive no longer creates a session for tabs on Home - Claude Opus 5.5, low; Debug

### Agent
- Meta: Claude Opus 5.5; low; Debug; completed, live unverified
- Version: 0.2.413
- Fixed `oc revive-tabs` (src/packages/opencode/src/cli/cmd/oc.ts): a tab with no `sessionID` (ledger drops it on Home, packages/tui/src/app.tsx) went through `launchProject(directory)`, which calls `bootstrapSession` for any target. Added `home` option to `launchProject` and a hidden `--home` flag on `oc launch`; the first tab and every `spawnTab` pass it when the tab has no session, so any mix of Home and session tabs reopens as-is.
- Verification: `tsc --noEmit` clean for oc.ts; `bun test test/config/revive.test.ts` 35 pass. Live WezTerm /revive with mixed Home/session tabs not run.

### User
Revive
- Tabs that were on the Home screen come back on the Home screen after /revive instead of opening a new empty session.

---

## 2026-11-24 (~01:53) - v0.2.413 decemberHerbie - Mirror to a Mac no longer fails with ENOTSUP - Claude Opus 5.5, default; Debug

### Agent
- Meta: Claude Opus 5.5; default; Debug; completed, live unverified
- Version: 0.2.413
- Fixed `oc oc mirror receive` (`src/packages/opencode/src/cli/cmd/oc.ts`): `Bun.write(bundle, Bun.stdin)` -> `pipeline(process.stdin, createWriteStream(bundle))`. On macOS Bun copies stdin with `fcopyfile`, which throws ENOTSUP when stdin is the ssh socket, so every mirror to a Mac failed. Windows receivers did not hit it.
- Verification: on the Mac, piped 300 KB over `ssh mac` into bun: old call reproduced `ENOTSUP ... fcopyfile`, new call wrote identical bytes (sha1 match), and empty stdin wrote a 0-byte file (empty-bundle case). Full /mirror not run: the Mac needs this build first (`/revive` there).
- Applied this PC's source (caf905c + uncommitted fix) to the Mac by user request: bundle via scp, then the Mac's own `oc oc mirror receive --dirty overwrite` with stdin from the file (sidesteps the bug). Mac's uncommitted Cursor provider edits and untracked `provider/cursor/debugTempImage.ts` discarded as asked. Mac still needs `/revive` to run the fix.
- Risk: version name from `bumpVersion.ps1` came out as a long garbled string; left as generated.

### User
Mirror
- Mirroring to the MacBook no longer fails with "ENOTSUP: operation not supported on socket, fcopyfile" once the Mac runs this build.

---

## 2026-11-23 (~23:31) - v0.2.412 vanillaChill - Home footer shows oc and OG versions - Claude Opus 5.5, default; Implementation

### Agent
- Meta: Claude Opus 5.5; default; Implementation; completed, live unverified
- Version: 0.2.412
- Changed `Version` in src/packages/tui/src/feature-plugins/home/footer.tsx: renders `versionLabel(api.app)` = `oc v<displayVersion sans suffix> ∙ OG v<version>` (sidebarTools.tsx:972 format, no green `-`); directory width budget now measures the label
- Verification: `tsc --noEmit` in src/packages/tui clean; home page not viewed live (needs `/revive`)

### User
Home page
- The bottom-right corner now shows the oc and OpenCode versions, like the session sidebar.

---

## 2026-11-23 (~21:52) - v0.2.411 emacAnthem - Swarm claim fixes, lost subagent results, steering race, Cursor ledger items, API spend line - Claude Opus 5.5, default; Implementation

### Agent
- Meta: Claude Opus 5.5; default; Implementation (swarm handoff, verified claims); completed, live unverified. Uncommitted.
- Version: 0.2.411
- Fixed F18 `config/revive.ts` `openTabCommand`: escapes `;` in the folder (live in Windows Terminal); revive test updated.
- Fixed F36 `cursor/protocol/deviceId.ts` `parseWindowsMachineGuid`: hashes only the GUID; new `test/provider/cursor/deviceId.test.ts`. Changes Cursor device identity once.
- Fixed lost subagent results (26 of 74 in the swarm): `session/prompt.ts` `pendingClaudeUser` counts from the turn's original parent (`steeredParentID`) after a steer split and skips prompts an assistant already answered; regression test in `test/session/prompt.test.ts`.
- Fixed 76 of 78 REAL claims from `~/.config/opencode/plans/2026-11-23-claim-verification.md`: Cursor C10 C21 C32 C35 C47 C48 C49 C51 C52 C54 C55 C57-C61 C63; opencode/core C4 C5 C8 C9 C11 C39-C43 C64 C67 C71-C73; TUI dialogs C2 C3 C13-C18 C26-C28 C76 C77 C79-C81 C88 C93-C95 C97; sidebar/updaters C19 C20 C24 C25 C74 C84-C86 C89-C91 C100-C106 C108-C112. New `test/provider/cursor/editSafety.test.ts`.
- Kept C34 (macOS pid-reuse window; no simple close). Reverted C66: `renameFallback.test.ts` requires skipping a failed model at another variant; by design.
- Changed agent work: C8 failed listener lookup still trusts live state; C111 only an older build fails; C106 callers show save errors.
- Fixed core `util/processDarwin.ts`, `util/ocItems.ts`: `bun:ffi` now `require`d on first use, not imported. Node bundles (`plugin/azure.ts`, `npm.ts` via processTree) failed `ERR_UNSUPPORTED_ESM_URL_SCHEME`; pre-existing since processDarwin (v0.2.332), core source otherwise equal to HEAD. `Npm.add` Node test and azure test now pass; Azure entry removed from Known failures.
- Fixed F29 gap `agent/subagent-permissions.ts`: read-only rules name `session_complete`/`session_failed` deny. `Permission.disabled` special-cases those two (only a rule naming them counts), so the `*` deny left them listed; execution was already denied at `ctx.ask`. Test extended in `plan-mode-subagent-bypass.test.ts`.
- Fixed from review `session/queue.ts` cancel: re-reads the row inside the delete transaction (another process could claim it after the outside read).
- Fixed from review `cursor/context/skills.ts`: scan via core `Glob.scan` (same as host `util/fingerprint.ts`) instead of `Bun.Glob` followSymlinks; probe: junction cycle terminates.
- Fixed from review `tui/src/pushAutoDelete.ts`: `claimed` id set so sweep and leave-session never delete one session twice (false "failed" toast).
- Kept (review, checked): Cursor `~` paths consistent (host `edit`/`apply_patch` call `expandHome`); pushAutoDelete reuse safe (new prompt sets in-progress, clearing complete, `session.ts:847`); scheduledResume cross-process lost cancel on exit (was always lost before), resume count reset on cancel (designed), three-contender stale-lock race (two processes share the file).
- Risk/limits: C42 Terminal close timeout only, launcher surviving force-kill not killed; C52 tiny parent-dir swap window; C54 reminders lost if first write fails; C60 guesses first dash without provider; C61 not reproduced; C86 gap between prepare and install; C89 cannot see server-side plugin retry; C16 PATCHes may arrive out of order; F76 long-open terminal delays sync reload; macOS dataless folders listed.
- Fixed steering race `claude-code/steering.ts` `onReplay` + `streamWriter.ts`: the split waited for the async receipt save (`steer.delivered()`), so text Claude streamed meanwhile went to the reply before the steer (`steering.test.ts` "a steer reaches the running turn" failed 2 of 11 runs, empty second reply). `StreamWriter.hold()` on replay buffers output; `splitAt` emits the split then the buffer; `release()` on receipt failure and close. Test `streamWriter.test.ts`. Probe first ruled out `pendingClaudeUser` (equal to HEAD's lookup on all 8 test timelines).
- Fixed Cursor F40 `pump.ts`: failed progress continuation saves the checkpoint, then fails the turn (was a normal stop).
- Fixed Cursor F44 `session.ts`: `awaitingResume` keeps a Run open between result delivery and the next pump. Limit: a real cancel in that gap waits for replacement or the hard deadline.
- Fixed Cursor F48 `imageInput.ts`, `prompt.ts`: tool-result `image-data` (AI SDK 6) attached on a fresh Run; in-turn tool results get an explicit "not shown" note (exec replies are text only).
- Fixed Cursor F51 `readResult.ts`: nested AGENTS.md reminder kept for read_result/mcp_result. Left: `pi_read_result`.
- Fixed Cursor F53 `descriptors.ts`: MCP server named like the default keeps full tool names. F52 partial: bare `name` without provider still guesses the first dash.
- Fixed F29 gaps `session/prompt.ts`: read-only child's brief `@file` parts read through its rules (no cwd bypass); `refuseInReadonly` blocks command `!` shell and subtasks. ToolSearch kept exempt (schemas only; later calls guarded). Tests in `prompt.test.ts`.
- Added Claude API spend line: `accounts.ts` `addApiSpend` tally (local day/month, in pool file), `turnStream.ts` adds API-account turn cost, `sidebarUsage.tsx` shows `Claude API $x today · $y mo` or `out of credits`. Risk: pool file last-writer-wins across oc and native; CLI cost estimate only.
- Added personal agents `general-opus-5.5-api`, `advisor-fable-5.2-api` (`claudeAccount: ~/.claudeApi`). Ran one `general-opus-5.5-api` turn; no pool warning.
- Verified 79 low claims plus 3 unsure with 17 GLM Flash agents: 56 REAL. Fixed 41 with 8 Opus API agents (each re-checked first), skipped 15 with reasons; list in `~/.config/opencode/plans/2026-11-23-claim-verification.md`. Notable: Cursor open Runs pinned against conversation eviction (`conversationBind.ts` pin/unpin in `session.ts` register/close), generateImage symlink escape into a missing folder (test), GOAWAY ping no longer destroys draining Runs, edit remap path compare case-insensitive on win32 and refuses non-files, Cursor skill precedence now host order (later roots win), `run_after_turn` refuses a second call per turn, revive resume newest chain first, failed job spawn deletes its folder, Jev score must be 0-1, usage tags `20m`, pooled usage merge per account, Claude dirs deduped, single update and Update all exclusive, Explorer comma paths quoted verbatim (main agent: only comma paths, trailing `\` trimmed), WT scripts use resolved pwsh, script palette ids `encodeURIComponent` (old custom keybinds on punctuated script names change), ocCommands folder saves awaited.
- Fixed from GLM review of the claim fixes `cursor/session.ts`: a cancel held only by `awaitingResume` closes the Run after `AWAIT_RESUME_GRACE_MS` (30 s) if no step began reading (no hard deadline covers that gap). Test in `lateCancel.test.ts`. Rejected: pin-count leak (registerSession returns early for a registered session).
- Fixed `opencode-sessions.js` (user repo, uncommitted, approved): `messages()` reads the `X-Next-Cursor` header; `collectMessagePages` stops with pages read so far when a guessed message-id bookmark is rejected. Its tests 74/74. Live after an oc restart (plugin loads from that file).
- ERROR: one-offs not reproduced: `steering.test.ts` "delivered steer revert ... resets an empty conversation" (receipt missing, during edits under load; 10/10 since); tui `DiffViewerFileTree` empty render once (3/3 since; untouched).
- MISTAKE: a subagent edited `prompt.test.ts` with Python despite the Edit-only rule; checked: no CR/BOM, additions only. Restate the rule in every implementation brief.
- Verification (final tree): typecheck core, opencode, tui pass. core 1097 pass 0 fail. tui 809 pass, 5 known fail. opencode provider/session/agent/tool/config/permission/plugin/util/background 3858 pass, 1 known intermittent (`@<agent>:<level>`) plus the grace test, which ran against `session.ts` loaded before its edit; rerun after: lateCancel 3/3, cursor + prompt 230 pass 0 fail. Steering file 10/10 after the race fix. Live: F36 one Cursor turn answered normally on the installed build; user saw no sign-in or device prompt. Not run live: F29 on a real Cursor read-only child, lost-result fix with a real subagent burst, API spend line on screen, two-machine sync, macOS (C34 C40 C42 C91 C111 brew, Finder alias, dataless, Mac tool guard).
- Risk: Mac runs 0.2.407, which ignores `readonly: true`; do not use `review-*` there until updated.

### User
Subagents
- Background subagent results that arrived while a Claude turn was starting or ending are no longer lost.
- A read-only subagent no longer sees the tools that mark a session complete or failed.

Cursor
- Cursor now sees the same device id as its own app on Windows, so it may ask you to sign in again once.
- Cursor edits of files in your home folder, files with non-UTF-8 bytes, and repeated matches on one line now work safely.
- Cursor finds nested skills, uses the right subagent names, and no longer adds a symlinked AGENTS.md twice.
- Cursor now sees images that a read returns, keeps nested AGENTS.md reminders on reads, reports a failed continuation as an error, and keeps an MCP server named "opencode" working.
- A late cancel no longer cuts off a Cursor reply between tool results.

Claude
- Text Claude writes right after reading a message you sent mid-turn now always appears under that message.
- The sidebar Usage section shows a Claude API line with today's and this month's spend on API credits.

Read-only subagents
- A read-only subagent cannot read brief files its rules deny, and cannot run command shell steps or start subtasks.

Smaller fixes (41 from the low-priority bug list)
- Cursor: long runs keep their saved state, image writes through links stay in the project, server shutdowns let running replies finish, and web search errors show as errors.
- Sidebar usage: short windows read like `20m`, duplicate Claude folders show once, and switching accounts no longer mixes readings.
- Updaters: an app that is already current shows as current, and one update at a time runs.
- Dialogs and scripts: subagent toggles save in order, failed sync saves show the real state, plugin names keep their scope, and Windows Terminal scripts use the real PowerShell path.
- `run_after_turn` queues one command per turn and refuses a second.
- session_read works on long chats again (opencode-sessions plugin, after a restart).

Sessions and queue
- Cancelling a queued prompt that is already sending now says it is busy instead of "Cancelled".
- Cancelling a scheduled resume holds even when the schedule file is briefly locked.
- Push session auto-delete no longer deletes a session you open during the sweep or shows a false failure.

Windows Terminal, revive, and updaters
- Folders with a semicolon open correctly in new Windows Terminal tabs.
- /revive only builds a real oc source folder, and several updater and dependency rows report their true state.

Dialogs and sidebar
- Many dialog and sidebar fixes: hotkey conflicts are caught, saves report errors, schedule times near midnight stay on the right day, and script and usage rows show correct values.

---

## 2026-11-23 (~04:17) - v0.2.410 eggoEnabled - Sync only real files, read-only subagents, Cursor sh commands, sync idle - Claude Opus 5.5, default; Implementation

### Agent
- Meta: Claude Opus 5.5; default; Implementation (imp, swarm handoff F4/F29/F54/F76); completed, live unverified. Uncommitted.
- Version: 0.2.410
- Fixed F4 `core ocItems.ts`: lstat classifier `classify`/`heldReason`/`heldPath` runs before any readdir or read, top folders and root segments from home included. Held: symlinks, junctions, non file/dir, Windows REPARSE/OFFLINE/RECALL attrs (`GetFileAttributesW` via lazy bun:ffi, `\\?\` prefix), shortcut extensions, `.name.icloud` stubs (held under the real name; `.SKILL.md.icloud` marks a skill), macOS dataless (`blocks==0 && size>0` then `/usr/bin/stat -f %Xf`), Finder alias header. `collect().held` id or prefix -> reason; `isHeld`: exact, `/` child, or `:` prefix. Any held file holds its whole skill. Held key file or `.name.icloud` key stub holds `${file}:`.
- Fixed F4 `core ocSync.ts`: held ids keep previous state (no tombstone), leave manifest, skipped in `pull` and `applyPulled`; held ids join the `_etags` key.
- Added held rows: /sync "Not synced", Export "Not exported" (`itemTree.heldOptions`).
- Changed test (intended): "a dangling link marks its category partial" -> held, not partial.
- Changed personal: `~/.opencode/commands/agent-push.md` now real file, `~/.claude/skills/agent-push/SKILL.md` links to it (hash unchanged 13074186...; backup `%TEMP%\agentPushSwap-20261123`). `.claude2`/`.claude3` skill copies identical, untouched. File header still says "Not a symlink; edit both" (left: editing changes synced hash).
- Fixed F29: Cursor `SubagentArgs.readonly` -> `resultMetadata.readonly` -> `pump.ts` `markReadonlySubagentCall(toolCallId)`; `task.ts` takes it by `ctx.callID` (no tool arg). Child gets `READONLY_MARKER_RULE`; `prompt.ts` appends `readonlySubagentRules` last on every turn of a marked session: deny `*`, replay earlier rules for read/grep/glob/list/websearch/webfetch/external_directory (never upgraded), deny read `mcp:*`. Writable child resumed read-only -> refused.
- Added `readonly` agent field (core `v1/config/agent.ts`, `Agent.Info`): same marker. Not in `options` (those reach LLM request options, `session/llm/request.ts:122`).
- Added personal `review-*` entries (grok-4.6/4.7, glm-5.3(-flash), gpt-6.2-sol, gpt-6.1-terra) with `readonly: true` in `agents/sub/general.md`; subagents skill names them. Risk: oc before v0.2.410 (installed PC build, Mac 0.2.407) puts `readonly` into options and runs them writable; use only after /revive.
- Fixed F54 `shellTimeout.ts`: removed `exec /bin/sh <wrapper>` command rewrite and `preferWrapperCommand`; sh/dash/other follow Windows branch (real command, foreground at Cursor window, background refused). bash/zsh unchanged.
- Fixed F76 `syncPeer.ts`: `idle()` = `ServerIdle.report` (SessionWork via `makeRuntime` shared memoMap, shell jobs, PTYs) + `busyClaudeProcesses` (live child with non-abandoned turn, background tasks, or guardPending). Removed session.status map and 2 h cutoff. Long-open terminal delays reload.
- Fixed `global-lifecycle.ts`: `stopToolGuardChecks` before `disposeAll` clears stored Claude guards and aborts in-flight checks (deny, not hang on disposed services).
- Fixed from review: `toolGuard.ts` aborts a callback read after child exit; `sessionManager.ts` LRU and idle eviction spare a child with `guardPending`.
- Kept (review, reasoned): abandoned turns not busy for reload; task-brief attachments and slash commands inside a read-only child (pre-existing, user-driven); ToolSearch exempt; sentinel parse on foreground output; shell kind vs `Shell.acceptable`.
- Risk: macOS dataless folders are still listed (files inside held). Key stub check covers only the chosen settings file name.
- ERROR: `plugin/azure.test.ts` Node run fails `ERR_UNSUPPORTED_ESM_URL_SCHEME` (bundle pulls `processDarwin.ts` bun:ffi); none of this diff in the bundle; logged in `docs/dev/testing.md`.
- Verification: typecheck core, opencode, tui pass. Full provider/permission/tool/session/server/agent/plugin run 3664 pass, 2 fail (azure known; task readonly test passed alone, file edited mid-run). After review fixes: core ocItems/ocSync 21 pass; claude-code, task, agent, cursor, plugin/cursor 1038 pass 0 fail. Real `claude` CLI guard test with read-only session (fake LLM) passed. Probe: `busyClaudeProcesses` ignores closing/abandoned (deleted). Real config collect: only held item was agent-push link before swap, none after. Agents scan: six review-* parse with `readonly: true`. Not run: live Cursor turn, two-machine sync, macOS, F18, F36, claim verification wave (claims in `%TEMP%\swarm20261123\claims.tsv`, waiting for user go).

### User
Settings sync and export
- Sync and Export now skip links, junctions, shortcuts, cloud placeholders, and Finder aliases, and never treat them as deleted.
- The /sync and Export dialogs list those skipped items with the reason.

Subagents
- A read-only subagent requested by Cursor can now only read, search, and use web tools, even under a command that allows shell.
- An agent entry can set `readonly: true` for the same behavior; new `review-*` entries use it after `/revive`.

Cursor and sync
- Cursor shell commands on sh or dash now show and check the real command.
- Sync waits for real idle (running sessions, shell jobs, terminals, Claude background work) before reloading projects, instead of guessing from a 2-hour limit.

---

## 2026-11-23 (~01:51) - v0.2.409 lonelyPigtail - Forward oc rules to Claude Code - Claude Opus 5.5, default; Implementation

### Agent
- Meta: Claude Opus 5.5; default; Implementation; completed. Uncommitted.
- Version: 0.2.409
- Added Claude tool guard: `toolGuard.ts` registers stream-json `PreToolUse` callback per process (CLI 2.1.317+); `session/claudeToolGuard.ts` maps built-ins to oc permissions; `session/tools.ts` publishes latest ruleset per session. Unknown, failed, or timed-out checks block.
- Changed `shell.ts`: `extra.claudeShell` reuses real permission scan for Claude's Bash/PowerShell, then stops before running.
- Fixed turn watchdog: pending guard answer no longer ends turn.
- Changed personal `/spit`, `/spitS`, `/ask`: read-only shell allowlist denies Python, redirects, `--output`, `--ext-diff`, `--pre`, credential names. `/ask` edit now denied.
- Changed `commandPermissions.test.ts` (intended): `imp` allows `external_directory`, because Claude's Write outside project now follows oc's default `ask`.
- Added `toolGuard.test.ts`: real CLI deny, allow, and `ask` flows. Guard-off control with CLI reported below 2.1.317 wrote denied file; guarded run blocked it.
- Risk: existing `ask` rules now prompt on Claude's native tools. Claude shell cwd changes are not tracked by guard path scan. CLI below 2.1.317 logs warning and has no guard. Mac live check pending.
- ERROR: `prompt.test.ts` "keeps the level" intermittent from unbounded concurrent part order, code untouched here; clean-HEAD comparison could not run because temp copy lacked workspace modules. `scheduledResume.test.ts` EPERM failed once, passed rerun.
- Verification: Claude provider, permission, tool, session suites 2062 pass, 3 fail before test update; `commandPermissions` + `toolGuard` then 3 pass; remaining 2 logged in `docs/dev/testing.md`. Live from source with real Haiku, isolated DB and project: `/spit` denied Python and ran `git status`; build ran Python; build pattern rule stopped native PowerShell through `PreToolUse`, and an allowed command ran. Not live-tested: `ask` prompt, Mac.
- Fixed Claude Code provider dropping oc system text: global `AGENTS.md`, other `instructions` files, `user.system`, and `experimental.chat.system.transform` additions (ponytail, opencode-planner) never reached the CLI.
- Added `Instruction.claudeCode`: `system` minus files the CLI loads (`~/.claude/CLAUDE.md`, its `@` imports, project `AGENTS.md`/`CLAUDE.md`). Imports read one level deep.
- Added `CLAUDE_CODE_INSTRUCTIONS_OPTION`: `request.ts` sends all system text after the lead; `prompts.ts` appends it under `## oc instructions`. Tool turns only; title and text-only calls stay small.
- Kept process reuse: instruction changes apply at next spawn and do not retire a live process, so prompt cache and background jobs survive.
- Changed personal `~/.config/opencode/opencode.jsonc`: `claudeSettings.outputStyle = "default"`, so oc Claude sessions drop Concise; desktop Claude Code keeps it.
- Updated wiki `Claude-Code.md` (unpushed).
- MISTAKE: first version forwarded oc `bash`/`bgStatus` shell notes to Claude as if true. Fixed with personal `~/.config/opencode/claudeInOpencode.md` under `instructionsByModel["claude-code/*"]`, loaded after global `AGENTS.md`. Rule: check forwarded text against the receiving harness's tools.
- Fixed `CLAUDE_IMPORT`: relative `@path` imports now count as CLI-loaded. Pass probe covered tilde and relative imports and override order; this cleanup needs `/revive` and a new Claude chat to run live.
- Fixed PowerShell guard gap in personal Windows `~/.claude`: hook matcher now `Bash|PowerShell`; added `hooks/blockShellCredentials.ps1`; `blockShellSrcWrites.ps1` also catches `[IO.File]::Write*`/`Append*`. Prior 30-day oc transcripts had 3516 native `PowerShell` calls, 9 matching src writes, 8 naming credential files (contents not judged).
- Risk: hook is text matching; wildcards or a filename built at runtime can evade it. Mac `~/.claude` hook unchanged (`Bash` only); PowerShell availability there unchecked.
- Fixed `ensureSkillPlugin`: same-name `~/.claude/skills` entry hides oc's copy only when `SKILL.md` is identical (CRLF ignored). Differing copies stay available as `oc:<name>` (`build-notes`, `build-notes-archive`, `refinement`, `trace`). Added regression test; updated fixture because an empty same-name folder no longer counts as a native skill.
- Kept ponytail on by user decision pending testing. `/btw` stays unsupported on Claude Code; user does not use it.
- Verification: real hook scripts 10/10 with Bash and PowerShell payloads; affected suites 56 pass; opencode typecheck pass. Fake-API CLI probe never reached tool execution, but live oc session `ses_df8c26e70ffe0Jk9a5cVn7cVlj` confirmed `PreToolUse:PowerShell` ran `blockShellCredentials.ps1` and blocked the command. Live after second `/revive`: appended prompt has harness notes, then `claudeInOpencode.md`, ponytail, no `principles.md` copy; `outputStyle: default`; plugin links the 4 differing oc skills and omits the 2 identical ones.
- Verification: `instruction`, `subagentHint`, `fundamentalTools` 53 pass; opencode typecheck pass. Throwaway probe through `prepare` and a fake CLI passed (no duplicates, plugin text present, text-only turn excluded), deleted. Real CLI init reports `output_style: default` with the setting, `Concise` without, against a dead local API. Live after `/revive` (session `Foster - Greeting`): appended prompt has global `AGENTS.md` and ponytail, no `principles.md` copy; `claude.exe` runs with `outputStyle: default`. Not judged: whether reply quality improves over time.

### User
Claude Code in oc
- Claude models in oc now receive your oc harness rules, instruction files, and plugin prompts such as ponytail.
- Files Claude Code already loads are not sent twice.
- oc Claude sessions now use the default output style, while the Claude desktop app keeps Concise.

---

## 2026-11-22 (~12:16) - v0.2.408 untitledTax - Fixed 47 bugs from a whole-fork swarm - Claude Opus 5.5, default; Implementation

### Agent
- Meta: Claude Opus 5.5; default; Implementation; completed, live unverified. Uncommitted.
- Version: 0.2.408
- Process: 240 read-only hunt runs over fork-only code (Grok 4.6/4.7, GLM 5.3/Flash, a few GPT Sol/Terra), 8 roast runs, 96 cross-model verifiers, 17 diff reviewers. Skipped generated Cursor pricing data and the Claude Code provider swarmed in v0.2.407. Ledger: `~/.config/opencode/plans/2026-11-22-swarm-oc.md`; report: `.html` beside it.
- Fixed sync: case-only rename no longer deletes the new file; etag kept only after every wanted item applied; mid-scan read failure skips the item as `partial`; locked key file aborts instead of becoming `{}`.
- Fixed revive/server: `/update` refuses untracked files at target paths; stale/corrupt revive claims recover; secret staged, ACL-protected, renamed; `icacls` by absolute path; shutdown survives failed pane kill and process snapshot; failed recovery still reaches restarter and keeps `.old-*`; second `/revive` during reply wait refused.
- Fixed Cursor: real shell/delete outcomes; write stats; pathless delete error; hex IPv4-mapped SSRF block; JSONC and `**/`; hunk `---` lines and rename paths; Max mode on continuation; ls not rejected as read; image-save refusals throw; locked snapshots kept; proxy stop during startup; bounded auth polls; `exec` arity 3 so approval cannot save `exec *`.
- Fixed tools/TUI: cua kill exemption keyed on pid + creation time; driver orphan; Jev wrong-class auto-accept; schedule clock bounds; session tail newest-first; `ownerOnce` retries failed identity; wake listener leak; UTF-16 tails; root picker cleanup; quoted launcher paths; reload failures warn; `shortModelName`; project titles with regex characters.
- Kept by design: cancel of a claimed queue row (test requires it); abort during Cursor setup (pump handles it; attempted fix reverted).
- TODO: user decisions F36 device id, F4 sync links, F29 read-only Cursor subagents, F54 approval prompt text, F18 wt semicolons, F76 2 h busy rule. 31 other left items and about 359 unverified lower-priority claims are in the ledger.
- Verification: typecheck core/opencode/tui pass. core 31 pass; opencode covering set 307 pass; tui 803 pass, 5 fail, and the same 5 fail on a clean HEAD copy. Throwaway probe 8 pass, deleted. Missing: live Cursor turn, live sync between machines, `/revive`, installers, macOS run, whole opencode suite.
- ERROR: tui `questionRestored.test.tsx` (4) lacks a Sync provider and `pwshUpdateMac.test.ts` (1) expects POSIX paths on Windows; both fail on clean HEAD. `diff-viewer-file-tree` failed once and passed on rerun.
- MISTAKE: a read-only Grok 4.7 hunter ran a real clipboard write, replacing then clearing the user's clipboard. Rule: swarm prompts must say inspect only, never execute code or change clipboard, processes, settings, network, or git.
- MISTAKE: verifier GLM Flash called the broken `ocSession` regex correct; a probe proved it wrong. Rule: run a probe when a verifier reasons about regex or parser behavior.

### User
Bug fixes
- Settings sync no longer deletes a file renamed only by letter case, and no longer loses settings when a file is locked.
- `/update` now refuses to overwrite an untracked file, and `/revive` recovers better from failed restarts.
- Cursor now sees real results for failed shell commands, deletes, and file writes, and keeps Max mode on follow-up requests.
- Approving one wrapped Cursor shell command can no longer silently approve later ones.
- Computer use can no longer force-close an unrelated app that reused an old process id without asking.
- Long PowerShell logs, launcher paths with spaces, the file picker shortcut, and folders named like `C++` now work correctly.

---
