// Host-set call options. oc writes them in session/llm/request.ts; the language model reads them in callOptions.ts.
import type { SessionV1 } from "@opencode-ai/core/v1/session"

export const CLAUDE_CODE_PROVIDER_ID = "claude-code"
export const CLAUDE_CODE_SESSION_OPTION = "opencodeSessionID"
export const CLAUDE_CODE_AGENT_OPTION = "opencodeAgent"
// Agent config key: a Claude config dir from `accounts` that the agent's sessions start on.
export const CLAUDE_CODE_ACCOUNT_OPTION = "claudeAccount"
// Set on command turns (turn rules or `toolHost`): a JSON `CommandToolPlan`.
export const CLAUDE_CODE_COMMAND_PERMISSION_OPTION = "opencodeCommandPermission"

/**
 * Claude Code built-ins behind each oc tool. A command turn gives Claude the built-in instead of
 * the oc proxy when the tool is in `CommandToolPlan.native`, and a tool oc denies turns its
 * built-ins off. Every built-in that does an oc tool's job belongs here, or that tool's permission
 * misses it: `Monitor` runs shell commands and `TaskStop` stops Claude's background Bash jobs
 * (which replace oc's `bgKill`), so both follow `bash`.
 */
export const CLAUDE_NATIVE_TOOLS: Record<string, string[]> = {
  bash: ["Bash", "PowerShell", "Monitor", "TaskStop"],
  edit: ["Edit", "MultiEdit", "NotebookEdit"],
  write: ["Write"],
  read: ["Read"],
  glob: ["Glob"],
  grep: ["Grep"],
  webfetch: ["WebFetch"],
  todowrite: ["TodoWrite", "TaskCreate", "TaskUpdate", "TaskGet", "TaskList"],
  // oc skills reach `Skill` through the `--plugin-dir` link (skillPlugin.ts).
  skill: ["Skill"],
}

/**
 * Claude Code built-ins oc has no proxy for, keyed by the oc permission that governs them. oc may
 * not offer the tool itself (websearch needs Exa or Parallel), so only the command's rules decide.
 */
export const CLAUDE_HARNESS_ONLY_TOOLS: Record<string, string[]> = {
  websearch: ["WebSearch"],
}

/**
 * Claude Code built-ins oc never hosts. The worktree tools move the CLI's cwd out of the oc
 * session's directory, so oc's snapshots, undo, diffs and path checks miss every edit. The
 * scheduling tools keep their jobs in the CLI process only, so any respawn drops them; oc's
 * `schedule_*` tools replace them.
 */
export const CLAUDE_UNSUPPORTED_TOOLS = [
  "EnterWorktree",
  "ExitWorktree",
  "CronCreate",
  "CronDelete",
  "CronList",
  "ScheduleWakeup",
]

/**
 * How a command turn splits tools between Claude Code and oc. `native`: oc tool ids (keys of
 * `CLAUDE_NATIVE_TOOLS` or `CLAUDE_HARNESS_ONLY_TOOLS`) Claude runs itself when the turn allows
 * them; the rest go through the proxy. `closed`: other Claude built-ins stay off, because the
 * command's rules deny unlisted tools or the command forces oc tools. `deny`: Claude Code
 * permission rules (`Edit(//path/**)`) that carry the command's edit denials to Claude's own tools.
 */
export type CommandToolPlan = { native: string[]; closed: boolean; deny?: string[] }
// Comma-separated `CLAUDE_HARNESS_ONLY_TOOLS` built-ins the agent or session permissions deny.
export const CLAUDE_CODE_HARNESS_DENIED_OPTION = "opencodeHarnessDenied"
// Set when the turn's user message names its model explicitly; agent model overrides then keep it.
export const CLAUDE_CODE_EXPLICIT_MODEL_OPTION = "opencodeExplicitModel"
// The agent's own prompt (custom agent prompt, or the `instructionsByModel` base).
export const CLAUDE_CODE_AGENT_PROMPT_OPTION = "opencodeAgentPrompt"
// oc instruction files the CLI does not load itself, the message's system text, and plugin additions.
export const CLAUDE_CODE_INSTRUCTIONS_OPTION = "opencodeInstructions"
// "true" when an earlier reply in this chat ran on Claude Code: only then can a missing conversation have been lost.
export const CLAUDE_CODE_HISTORY_OPTION = "opencodeClaudeHistory"

// `denied` holds oc's permission or question rejection: the provider ends the turn and passes it on as
// the tool error, so the processor marks the turn blocked.
export type HostToolResult = {
  output: string
  title?: string
  metadata?: Record<string, unknown>
  attachments?: SessionV1.FilePart[]
  denied?: unknown
}
// `tools` names the turn's bound tools, so the provider can tell whether it may run one it starts itself.
export type HostToolExecutor = ((
  name: string,
  input: Record<string, unknown>,
  callID: string,
  signal?: AbortSignal,
) => Promise<HostToolResult>) & { tools?: ReadonlySet<string> }

/** oc's decision on one Claude built-in call: a denial message, or undefined to let it run. */
export type ClaudeToolGuard = (
  tool: string,
  input: Record<string, unknown>,
  callID: string,
  signal: AbortSignal,
) => Promise<string | undefined>
const MAX_CLAUDE_TOOL_GUARDS = 512
// oc session id -> its latest rules. A session evicted here is denied until its next step sets it again.
export const claudeToolGuards = new Map<string, ClaudeToolGuard>()
export function setClaudeToolGuard(sessionID: string, guard: ClaudeToolGuard) {
  claudeToolGuards.delete(sessionID)
  claudeToolGuards.set(sessionID, guard)
  if (claudeToolGuards.size > MAX_CLAUDE_TOOL_GUARDS) claudeToolGuards.delete(claudeToolGuards.keys().next().value!)
}

// oc session id -> its current turn's bound tools. Set by session/llm.ts per stream, so the provider
// runs proxied calls in-stream with full oc tool context. One active turn per session, so overwrite is safe.
export const hostToolExecutors = new Map<string, HostToolExecutor>()

// A user message sent while a Claude turn runs. A failed receipt save ends the turn.
export type ClaudeSteer = {
  messageID: string
  text: string
  modelID: string
  agent: string
  delivered: () => Promise<void>
}
export type ClaudeSteerSink = {
  // False when the turn cannot take it; the message then waits for oc's next step as usual.
  steer: (steer: ClaudeSteer) => boolean
  // A message the turn cannot take: the turn ends at its next tool boundary so oc's loop runs it
  // next. False when the turn is already stopping; the message then waits as usual.
  preempt: (messageID: string) => boolean
  // Takes back an admitted, held steer or a pending preempt. Unknown or written IDs return false.
  retract: (messageID: string, remove: () => Promise<void>) => Promise<boolean>
}
// oc session id -> its running Claude turn's intake for such messages. Set by turnStream.ts, used by
// session/prompt.ts (steer) and the delete-message route (retract).
export const claudeSteerSinks = new Map<string, ClaudeSteerSink>()

// Text-part metadata key set once Claude read a steered message; oc's loop then counts it as answered.
export const STEERED_METADATA_KEY = "steered"

// The `claude-code-*` arm matches nothing this plugin creates anymore (the
// per-account providers are gone; the pool selects CLAUDE_CONFIG_DIR at spawn).
// It stays so a stray suffixed id still routes to the Claude path instead of
// falling through to generic handling.
export function isClaudeCodeProvider(providerID: string) {
  return providerID === CLAUDE_CODE_PROVIDER_ID || providerID.startsWith(`${CLAUDE_CODE_PROVIDER_ID}-`)
}
