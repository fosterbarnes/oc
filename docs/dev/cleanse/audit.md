# Phase 1 audit: what reaches the model and drives a turn

Captures: `docs/dev/cleanse/captures/` (`<harness>.json` raw requests, `<harness>.md` readable), produced by the
probe `src/packages/opencode/test/tmp/verify/capture.test.ts` (scratch, gitignored): a fresh `opencode serve`
with isolated XDG and Claude config dirs, a git-inited project, one "Say hi." prompt, TestLLMServer as the model.

| Capture | Model path | System chars | Tools |
| --- | --- | ---: | ---: |
| native-default | `test/test-model` (default.txt) | 9732 | 31 |
| native-anthropicPrompt | `test/claude-sonnet-4-5` (anthropic.txt) | 9744 | 31 |
| native-gpt6 | `test/gpt-6.1` (gpt-astra.txt) | 5225 | 30 |
| native-gpt5 | `test/gpt-5.5` (gpt.txt) | 4091 | 30 |
| claude-code | `claude-code/claude-sonnet-4-5`, CLI 2.1.346 | 31459 (CLI prompt + oc append) | 12 + 16 deferred |
| claude-agent | `claude-agent/haiku` via Agent SDK | 9167 | 31 (MCP) |

Upstream comparison method: `UPSTREAM\opencode` (v1.19.3, `a1f604bbe0`) has no installed dependencies, so it
was not run. Its request was derived from source: same `system.ts` assembly, same prompt files, and its tool
registry. Every difference below was read in both trees.

## Audit table

Verdicts: keep, rewrite, cut. "Why it exists" comes from build notes and git history.

| # | Source | What it says or does | Why it exists | Verdict |
| --- | --- | --- | --- | --- |
| A1 | `provider/claude-code/prompts.ts` `MULTI_STEP_TASK_HINT` | Appended to every Claude Code spawn: "opencode requires the user to press "continue" after each turn ends ... When a question tool is available ... it waits for the answer without ending the turn." | Came with the original opencode-claude-code plugin (v0.2.83 squash): back then a turn that ended early needed a manual continue. | **cut**. False today: `autoContinueIncompleteTurns` defaults to `smart` (`index.ts:161`), and the default AskUserQuestion denial tells Claude "Stop now: end your turn" (`askUserQuestion.ts`). Also sent to tool-less spawns. |
| A2 | `prompts.ts:93` skills line | "prefer OpenCode skills (`oc:<name>`) over the user's own Claude Code skills from `~/.claude/skills`; those are for the Claude Code desktop app and may do oc-like things in a way that bypasses OpenCode." | Owner's setup: their `~/.claude/skills` held desktop-app skills (v0.2.131). | **cut**. A general user's `~/.claude/skills` are their own Claude Code skills; oc tells Claude to avoid them. |
| A3 | `prompts.ts:67` `MODE_SWITCH_PROXY_HINT`, `tool/modeSwitch.txt:2` | "(for example mockup or plan revisions while in imp)" | Written against the owner's `/imp` and mockup commands (v0.2.372). | **rewrite**: generic example. |
| A4 | `prompts.ts:96` | "Never start an OpenCode subagent through a shell (`opencode run`, `opencode.exe`)" | A real incident (build notes MISTAKE rule). | keep: cheap guard against a real failure. |
| A5 | `prompts.ts:97` | Background Bash and Monitor die with the Claude process. | True: restart, failover and `/reload` end the process. | keep. |
| A6 | `prompts.ts:32-41` `SUBAGENT_DISPATCH_HINT`, `:54-61` `QUESTION_PROXY_HINT` | Names the exact proxy tool names; says AskUserQuestion is disabled. | Live failures 2026-07 (TaskCreate confusion, bare `question`). | keep. The "disabled" claim is accurate whenever the hint is sent: see A15. |
| A7 | `prompts.ts:132` `replacedToolsText` / `replacedToolsTurnNote` | "This command limits X, so Claude Code's own versions are off this turn ..." | Command turns that strip built-ins. | keep. Agent-reported: the turn note can land one turn late after an account switch (`turnStream.ts:504` vs `:661`); not reproduced, listed under "not verified" in the report. |
| A8 | Claude Code spawn: appended system prompt never refreshed | `toolCatalogHash` (`spawnPlanning.ts:46`) and `processSettings` (`turnContext.ts:83`) leave out the agent prompt and instructions, so a live process keeps the prompt it spawned with. | Oversight. | **fix described, not applied** (Phase 3 result): respawning with `--resume` and a new prompt file does not help, because Claude Code 2.1.346 keeps a resumed conversation's appended prompt (V12). The working fix is to send changed instructions as a `<system-reminder>` block in the next user message; left for the owner (see report). |
| A9 | `session/llm/request.ts:346`, `session/tools.ts:110`, `session/queue.ts:242`, tui comments | Comments naming `imp`, `/spit`, `/think`, `agent-push`. | Owner's commands used as examples. | **rewrite** (comments only; no behavior). |
| A10 | `agent/agent.ts:293` hidden `rename` agent | Pinned to `opencode/muse-spark-1.3-contributor-free`, variant `low`. Conversation digest goes to a free Zen model. | Owner's model routing (free subagents, v0.2.83). | **fix**: no pinned model; use the provider's small model, else the session model (same as the stock `title` agent). Users can still set `agent.rename.model`. |
| A11 | `session/titleGen.ts:26-29` `RENAME_FALLBACKS` | `opencode/mimo-v2.6-flash-free`, then `openai/gpt-6-luna#medium`. | Owner's routing. | **fix**: fall back to the session's own model only. |
| A12 | `agent/prompt/title.txt:19-24, 50-51` | Rules about "spitballing, planning ..." and examples `/spit ...`, `/think ...`. | Owner's command names. | **rewrite**: keep the slash-command rule with a generic example. |
| A13 | `tool/sessionTail.ts`, `tool/registry.ts` | `session_tail` ("Use when this Claude session does not contain the turns on screen.") is registered for every native session, where the model already has the whole session. | Built for Claude Code catch-up; registered globally. | **fix**: Claude Code proxy only (native and Claude Agent drop it). |
| A14 | `session/tools.ts:99-100` | `turnPermission` (passed to subagents, background notices, `bypassAgentCheck`) is read from the raw last user message, while the step's own rules use `continuedTurnRules`. On a turn started by a synthetic notice, subagents start without the active command's rules. | Oversight when `continuedTurnRules` was added. | **fix**: pass the continued rules from `prompt.ts`. |
| A15 | Agent-reported: AskUserQuestion described as disabled while on, on open command turns | `QUESTION_PROXY_HINT` is added when `question` is proxied; the disallow list follows the static proxy defs. | | **checked, no change**: `proxyToolSelection.ts:28-37` maps the `question` proxy to `AskUserQuestion` in the disallow list on every path that forwards it; see verification log. |
| A16 | `tool/task.ts:415`, `tool/shell.ts:270` | A background subagent or shell notice carries the `turnPermission` from when the job started. If the user has since switched commands, the wake turn runs under the old command's rules. FORK says a typed message ends a command's rules. | Notices were made to keep "the rules of the turn they continue". | **fix**: notices carry no rules of their own; `continuedTurnRules` gives them the rules in force at the latest user message. |
| A17 | `session/prompt.ts:2081` active commands | Every non-subtask command becomes the active command, including built-ins `/init` and `/prompt`. After `/prompt` (rules `edit: deny`) every later typed message keeps edits denied and carries "[Active command: /prompt ...]". | `/prompt` gained `permission` later; one-shot built-ins were never exempted. | **fix**: built-in `/init` and `/prompt` run once and never become the active command. |
| A18 | `session/prompt.ts:122-136` output-limit continue | Hidden "Your last response hit the output token limit ..." prompt, up to 2 in a row, API models only. | Upstream native output sizing port. | keep: bounded, documented (FORK "Output limits"). |
| A19 | `session/prompt.ts:200` `commandHeader`, `activeCommand.ts` marker | "[/x is active ...]" before a command template; "[Active command: /x ...]" before later typed messages. | Active-command design (FORK row). | keep (with A17). |
| A20 | `tool/skillHint.ts` `<skill_relevance>` | Synthetic hint on new subagent briefs, only with a Jev key; brief sent to api.typesafe.ai. | Owner's Jev integration. | keep (off without a key); listed in Phase 2 triage. |
| A21 | `session/handoff.ts:132` | Handoff kickoff in the child session is a non-synthetic user message and carries the command's permission without the command. | Context-limit handoff. | keep; noted as a decision for the owner (behaves as designed: the child continues the same turn's rules). |
| A22 | `tool/schedule.ts` | A fired `schedule_prompt` is a non-synthetic user message. | So it inherits the active command like typed text. | keep; noted as a decision for the owner. |
| A23 | `session/instruction.ts` `withImports` | `@path` lines in instruction files inline other files. | Owner's harness rules repo (v0.2.418). | keep: a general feature (Claude Code has it). A repo's AGENTS.md can pull any local file into the prompt; noted in report. |
| A24 | `session/instruction.ts:228-243` `claudeCode` | Drops `~/.claude/CLAUDE.md` and its imports for Claude Code because "the CLI loads it"; a pool account's `CLAUDE_CONFIG_DIR` loads its own dir instead. | Avoid duplicate instructions. | keep; pool dirs link the shared `CLAUDE.md` (`accountManage.ts`), so the owner's setup gets it once. Edge case noted in report. |
| A25 | `session/prompt/gpt.txt` | Fully rewritten (107 to 41 lines), modeled on gpt-astra; drops upstream's autonomy, frontend and review sections, adds "Do not spawn subagents unless ...". | v0.2.269 rewrite. | keep: a deliberate prompt choice, applied only to GPT models with `apply_patch`; recorded as a decision for the owner. |
| A26 | `session/prompt/anthropic.txt` | Adds "# Code comments: match the surrounding comment density ..." | v0.2.269. | keep: general guidance. |
| A27 | `tool/question.txt` | Adds "Ask only when a missing answer materially changes scope ... otherwise pick the smallest sensible default." | Prompt tuning. | keep: general. |
| A28 | `tool/edit.txt`, `read.txt`, `glob.txt`, `grep.txt`, `apply_patch.txt`, `task.txt` | Describe oc's added params and behavior (CRLF handling, `hidden`, `literal`, default subagent, Add File overwrites). | Match oc's tool code. | keep. |
| A29 | Tool list: 21 oc-only tools on every native session (14 KB of descriptions and schemas) | `bgKill`, `bgStatus`, `clipboard`, 8 `cua_*` (only with cua-driver installed), `models`, `rename_file`, `run_after_turn`, 3 `schedule_*`, `session_rename`, `session_tail`, `task_cancel`, `time`. | Each is a FORK row. | keep except `session_tail` (A13); `cua_*` default-allow is a decision for the owner. |
| A30 | Revive mark, chain note, "Working directory initialized" | Synthetic text that reaches the model on the next turn. | FORK revive rows. | keep. |
| A31 | `provider/claude-code/spawnEnv.ts:110-121` | `CLAUDE_CODE_SHOW_THINKING_SUMMARIES`, `CLAUDE_CODE_ENABLE_TODO_TOOLS`, `CLAUDE_CODE_USE_POWERSHELL_TOOL` | CLI preview flags. | keep: still needed by CLI 2.1.346 (PowerShell tool present in the capture). |
| A32 | `provider/claude-code/messageBuilder.ts:19-34` | Strips oc's own failover question parts from history. | A 2026-09 leak. | keep: harmless guard. |
| A33 | `session/llm/request.ts:176` | `maxOutputTokens: undefined` for `openai`. | Rate-limit accounting. | keep. |
| A34 | `provider/claude-code/sessionSync.ts:94-100` | First Claude Code turn in a chat that so far used another model: no Claude conversation ever existed, yet oc blocks the turn on a question "Claude session lost: The Claude Code conversation for this chat is gone: opencode has no Claude conversation on record for this chat ... loses its own working memory." | The question exists for a real lost conversation; the "no record" case fell into it. | **fix**: with no recorded loss, start the Claude conversation with the last exchange and a plain notice; ask only when a loss was recorded. |

## Turn flows driven with fake models

| Flow | How | What happened | Verdict |
| --- | --- | --- | --- |
| Plain turn, each harness | capture probe | See captures. | ok |
| Slash command with its own permissions, then plain turns (Claude Code and native) | existing `commandPermissions.test.ts`, `commandPermissionsFlow.test.ts` (in the 59-test run) | pass | ok |
| Built-in `/prompt`, then a plain turn | `turnRules.test.ts` | edits stay denied (A17) | bug, fix in Phase 3 |
| Background job ends after a command switch | `turnRules.test.ts` | old command's rules return (A16) | bug, fix in Phase 3 |
| Model switch native to Claude Code | `flows.test.ts` | turn blocks on a false "Claude session lost" question (A34) | bug, fix in Phase 3 |
| Model switch within Claude (restart, other model) | existing `fakeModel.test.ts` | pass | ok |
| Fork at an earlier message (native) | `flows.test.ts` | fork request holds only the messages before the fork point | ok |
| Revert a message (native) | `flows.test.ts` | reverted turn absent from the next request | ok |
| Compaction (native) | `flows.test.ts` | next request: "What did we do so far?" + summary + new message (upstream behavior) | ok |
| Subagent `task` (native) | `flows.test.ts` | child gets only its brief; tools without `task`/`task_cancel`; parent gets `<task ... state="completed">` | ok |
| Background shell finishing, queued prompt, steer while Claude is busy | existing `backgroundShell.test.ts`, `queue.test.ts`, `steering.test.ts` | pass | ok |
| Claude Agent provider flows | existing `claude-agent/fakeModel.test.ts` | pass | ok |

## Hardcoded personal names in shipped code (`src/`, tests excluded)

Found by a search for the owner's name, machines, paths, commands, skills, models, and companion projects; each hit was then read in place.

| Where | Text | Verdict |
| --- | --- | --- |
| `opencode/src/agent/agent.ts:293` | rename agent pinned to `opencode/muse-spark-1.3-contributor-free` | fix (A10) |
| `opencode/src/session/titleGen.ts:27-28` | fallbacks `opencode/mimo-v2.6-flash-free`, `openai/gpt-6-luna` | fix (A11) |
| `opencode/src/tool/modeSwitch.txt:2`, `provider/claude-code/prompts.ts:67` | "while in imp" | rewrite (A3) |
| `opencode/src/agent/prompt/title.txt:50-51` | `/spit ...`, `/think ...` examples | rewrite (A12) |
| `tui/src/opencodeDeals.tsx:13` | `// Plan: ~/.config/opencode/plans/2026-11-25-zenDealsTracker.md` | rewrite (comment) |
| `core/src/util/ocMirror.ts:20` | `goon` (machine nickname) as an ssh example | rewrite (comment) |
| `tui/src/ocNewSession.ts:8`, `core/src/util/ocItems.ts:636` | `/Users/Foster`, `C:\Users\Foster` as examples | rewrite (comments) |
| `core/src/util/reviveResume.ts:5`, `opencode/src/session/{queue,tools}.ts`, `session/llm/request.ts:346`, `tui/src/prompt/{slash,part}.ts`, `tui/src/routes/session/{dialog-message.tsx,handoffCopy.ts}`, `tui/src/component/prompt/index.tsx:2192`, `tui/src/component/dialog-subagents.tsx:44` | `/agent-push`, `/spit`, `/imp`, `/think`, `/addSub` used as examples in comments | rewrite (comments) |
| `tui/src/theme/assets/drac.json`, `theme/dracVariants.ts` | color keys `fosterRosewater`, `fosterBlue`, ... | keep: internal theme keys, never shown; renaming would break custom themes that reference them |
| `tui/src/component/dialog-about.tsx:37`, license | "Foster Barnes (@fosterbarnes)" | keep: author credit |
| `core/src/util/ocRelease.ts:6` and users | `fosterbarnes/oc` | keep: the project's own repo |
| `tui/src/crow.ts`, `cli/cmd/attach.ts`, TUI publish route | Crow integration (env-gated) | Phase 2 triage (FORK row "Crow session lock") |
| `opencode/src/mcp/everything.ts` | special case for an MCP server named `everything-search` | Phase 2 triage (FORK row "Everything Search") |
| `opencode/src/tool/jev*.ts`, `skillHint.ts`, tui Jev key entry | TypeSafe Jev integration | Phase 2 triage |
| `tui/src/opencodeDeals.tsx` | OpenCode deals scraper (x.com via fxtwitter/syndication, Zen pricing page) | Phase 2 triage |
| `opencode/src/session/prompt/plan-reminder-anthropic.txt:10` | `/Users/aidencline/...` | keep: upstream text |
