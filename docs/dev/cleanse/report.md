# Cleanse report (2026-12-13, oc v0.2.424)

Branch `oc-cleanse` (not pushed, not merged). Phase commits: `7e29db2` audit, `760e560` triage, `71184aa` execute, `6858de8` upstream, then the finish commit. Working files: `audit.md` (what reaches the model, A1-A34), `triage.md` (every FORK row), `verification.md` (every check), `captures/` (prompt captures before, after Phase 3, and at the end), `proposedConfig.md` (your own config).

## Cuts

Everything below was removed in commit `71184aa` ("fix > command rules, Claude switch; patch > prompts").

| What it was | What you would have used it for | Why it was cut | Where recorded |
| --- | --- | --- | --- |
| Claude Code `multiStepContinuation` provider option and the "Continuing through multi-step tasks" text it added to every Claude Code system prompt | Nudging Claude to finish multi-step work in one turn | The text told Claude "opencode requires the user to press continue after each turn ends", which has been false since oc continues cut-off turns itself (`autoContinueIncompleteTurns`, default `smart`). It also told Claude a question "waits for the answer without ending the turn" while oc's own AskUserQuestion reply tells it to end the turn. A config that still sets the option loads and ignores it. | SCOPE.md "Retired oc features"; wiki `Claude-Code.md` row removed |
| The skills line in Claude Code's appended prompt ("prefer OpenCode skills over the user's own Claude Code skills from `~/.claude/skills`; those are for the Claude Code desktop app ...") | Nothing a general user wants: it steered Claude away from their own skills | It described one person's setup as if it were true for everyone. | audit A2 |
| `prepareSessionDirectoryMove` (Claude Code session manager) | Moving a Claude chat's working folder (retired `/work`, `/done`) | No caller since v0.2.171. A `movedTo` already saved in `sessions.json` still loads. | audit C1 (internal, no user feature) |
| The `skipped_version` read in the startup update notice | Skipping one release's notice | Nothing has written the key since v0.2.349, so the check could never be true. | triage C2 (internal) |
| Unused code: `asRecord`, types `WarmupAccountType`, `WarmupStateType`, `UpdateProgress` | Nothing | No users anywhere, tests included. | triage C3 (internal) |
| `session_tail` on non-Claude models (the tool stays for Claude Code) | Catching a Claude conversation up on turns it missed | Native and Claude Agent sessions already send the whole chat; the tool only added a misleading "this Claude session" description. | audit A13 |
| Hardcoded free OpenCode Zen models for automatic chat names (`opencode/muse-spark-1.3-contributor-free`, `opencode/mimo-v2.6-flash-free`, then `openai/gpt-6-luna`) | Naming chats for free | One person's model routing, shipped to everyone; on a setup without those providers, automatic names silently never happened (probe V16). Naming now uses `agent.rename.model` if set, else the provider's small model, then the chat's model. To keep the free model, see `proposedConfig.md` item 4. | audit A10/A11 |

Upstream removals ported in `6858de8` (not oc features): 8 unused upstream files (`b01498d3ff`), including a prompt file that carried an upstream author's home path.

## Proposed cuts (code left alone)

| What | Reasoning |
| --- | --- |
| OpenCode deals (`/deals`) | Undocumented until this run (now a FORK row). Every TUI tab reads x.com through unofficial fxtwitter and syndication endpoints plus the Zen pricing page, 1 minute after start and hourly, with no opt-in, and toasts new posts. One person's interest. If kept: off by default, documented on the wiki. |
| Jev tools and the Jev skill hint | Tied to one paid service (TypeSafe); the skill hint sends every new subagent brief to api.typesafe.ai. Off without a key. |
| Crow session lock | Integration with the owner's own companion app; Crow-named fields in a public HTTP route and the SDK. Off unless its env vars are set. |
| Claude Code `hostApi: "v2"` dialect | Only an OpenCode 2 entrypoint would set it; oc has none. Reachable only through a provider option. |
| `ocMirror` shims for v0.2.382 and v0.2.394 peers | Likely no such peers remain; not provable from code. |
| Kill all AI processes | FORK calls it a temporary workaround for runaway memory with an unknown cause. |

## What changed in the prompt path

Captures: `captures/<harness>.md` (before), `<harness>.phase3.md`, `<harness>.after.md` (end of run). Sizes, before to after:

| Harness | System prompt chars | Tools |
| --- | --- | --- |
| native, default prompt | 9732 to 9732 | 31 to 30 |
| native, Anthropic-style prompt | 9744 to 9744 | 31 to 30 |
| native, GPT 6 (Astra) prompt | 5225 to 5225 | 30 to 29 |
| native, GPT 5 prompt | 4091 to 4091 | 30 to 29 |
| Claude Code (CLI prompt plus oc's append) | 31459 to 30615 | 12 to 12 |
| Claude Agent | 9167 to 9169 | 31 to 30 |

Rewritten or removed text the model sees:

- Claude Code append: removed the "press continue" hint and the skills line (above). The `mode_switch` hint and `tool/modeSwitch.txt` no longer name the owner's `imp`/mockup commands ("a plan revision while an implementation command is active").
- Command header: built-in `/init` and `/prompt` now say "applies to this turn only ... no command is active after it", and later messages no longer carry `[Active command: /prompt ...]`.
- Title prompt examples no longer use `/spit` and `/think`.
- Comments naming personal commands, machines and paths were rewritten (no behavior).

Turn bugs fixed (each reproduced first with a fake-model probe, then shown fixed; `verification.md` V3-V4, V7, V14-V17):

1. After `/prompt` (or `/init`), every later plain message kept that command's rules: `/prompt` denies edits, so the rest of the chat could not edit files.
2. A background subagent or shell job that finished after you switched commands woke the chat under the old command's rules (a job started in a read-only command came back read-only after you moved to an editing one, and the reverse).
3. Subagents started from such a wake turn lost the active command's rules.
4. The first Claude Code turn in a chat that had used another model blocked on "Claude session lost ... loses its own working memory" for a conversation that never existed. A chat that really lost its Claude conversation still asks.
5. Automatic naming never ran on setups without OpenCode Zen (see cuts).

## Upstream

- v1 ported through `c618499abc` (v1.19.6), from `a1f604bbe0` (v1.19.3): `bbad8f350f` (failed TUI worker requests are answered), `ec80b0cc0e` (cap images re-sent from history), `b782d9d7f6` (PTY connect auth follows the routed path), `b01498d3ff` (unused files). Package versions set to 1.19.6, `baselineSha` updated.
- Claude Agent provider re-synced with OpenCode 2 `dev` from `173f6c6` through `a8d9916a9d` (81 tests pass), plus catalog fixes `908ea3f0e0` (renamed models keep working) and `7c1b4bb3e4` (model names).
- Not ported, recorded in SCOPE.md: Bun 1.4.4, `gitlab-ai-provider` bump (later); v1 unused-export cleanup, CI/nix/desktop commits, the terminal-title fix (oc's OpenTUI does not crash, V25), the Claude Agent web search relay (not planned); 15 OpenCode 2 TUI and session ideas that fit v1 (later, ranked below); OpenCode 2 services and runtime (not planned).
- OpenCode 2 ideas worth porting next, best first: find in session (`9d4c5a57a8`); shell commands that move to the background on timeout (`966168800c`, `b80a3891a4`); collapsible compaction summaries (`bb4acaefa9`); clickable session IDs (`7b830a4365`); prompt history and redo drafts (`89e66ae70e`, `a4af1a027f`); pasted-text placeholder fixes; keep scroll on send; questions keep dialog focus; clear an armed Esc interrupt when its run ends; percentage `compaction.buffer`; agent `name` frontmatter.

## Decisions for you to review

1. **Claude Code's appended prompt stays frozen per conversation (audit A8, not fixed).** oc writes the agent prompt and oc instructions (including plugin text) to Claude's appended system prompt once per process. I tried respawning the process with `--resume` when that text changes: Claude Code 2.1.346 kept the old appended prompt anyway (V12), so the change was reverted. The working fix is to send changed instructions as a `<system-reminder>` block in the next user message.
2. **Notices follow the current command.** FORK said a wake turn "keeps the rules of the turn it continues"; I changed it to the rules in force when the notice lands, because the old way let a command you had left come back (and contradicted "a typed message ends them").
3. **`/prompt` and `/init` are one-shot.** A user command named `prompt` still behaves like any other command (stays active).
4. **cua-driver tools on every session.** With cua-driver installed, every session and subagent gets 8 `cua_*` tools (about 8 KB of schema) and background input is allowed by default. Kept as designed; worth a look.
5. **`schedule_prompt` and handoff kickoffs look like typed messages** (audit A21, A22). They inherit the active command like typed text. Kept.
6. **`@` imports in instruction files** can pull any local file into the prompt sent to the model, including from a cloned repo's AGENTS.md. Kept (Claude Code does the same); worth knowing.
7. **The upstream "record sync" merge** (`git merge -s ours --no-ff c618499abc`) from `UPSTREAM-SYNC.md` was not made: this run does not merge. Run it after merging `oc-cleanse` if you want the Git merge base to advance.
8. **Your config shapes sessions more than oc does** (`proposedConfig.md`): the `ponytail` plugin appends its ruleset to every system prompt (Claude Code included) and `opencode-planner@latest` re-creates the `plan` agent you disabled.
9. **Personal names kept on purpose:** the drac theme's `foster*` color keys (renaming breaks custom themes that reference them), the About screen credit, and the `fosterbarnes/oc` repo URL.
10. **OpenCode Zen rejected your saved OpenCode key** ("Invalid credential") during the native test; free models worked without it. Check `/connect` for OpenCode.

## Not verified, and how to check

| Item | Why not | How to check |
| --- | --- | --- |
| A8 frozen appended prompt | Fix reverted (decision 1) | Change a global AGENTS.md during a Claude chat; Claude keeps the old text. |
| Claude Code, Claude Agent and OpenAI live sessions | Paid logins; this run used fake models for them (all scenario suites pass) | Run `docs/dev/claudeTestFlow.md` once on the installed build. |
| Pool-account edge of the Claude instruction de-duplication (audit A24) | Your pool folders link the shared CLAUDE.md, so it does not show on this machine | A pool folder without a linked `CLAUDE.md` would miss `~/.claude/CLAUDE.md`. |
| Live revive, `/update`, sign-in start | Would stop your running oc | After installing, run `/revive` once. |

Every other change has a `verified` entry in `verification.md`.

## Full suite

`.scripts\test.ps1` (V31): every unit package passes except tui's 5 known failures (`questionRestored` x4, `pwshUpdateMac`); opencode 5238 pass, 0 fail; typecheck clean. The httpapi exerciser's `effect` mode fails `GET /agent/sub` (230 pass, 1 fail), and fails the same way on the pre-cleanse commit, so it is older than this run; now listed in `docs/dev/testing.md` "Known failures". **Needs review:** that route's list does not return a freshly seeded subagent entry in `effect` mode.

## Install

Exit oc first, then from a fresh PowerShell in the repo (after merging or checking out `oc-cleanse`):

```powershell
.\.scripts\install.ps1 -NoBuild
```

The build is already in `src\packages\opencode\dist` (v0.2.424).
