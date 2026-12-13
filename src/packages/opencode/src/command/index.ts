import { LayerNode } from "@opencode-ai/core/effect/layer-node"
import { ConfigPermissionV1 } from "@opencode-ai/core/v1/config/permission"
import { ConfigCommandV1 } from "@opencode-ai/core/v1/config/command"
import path from "path"
import { InstanceState } from "@/effect/instance-state"
import { EffectBridge } from "@/effect/bridge"
import type { InstanceContext } from "@/project/instance-context"
import { Cause, Effect, Fiber, Layer, Context, Schema } from "effect"
import { Config } from "@/config/config"
import { ConfigCommand } from "@/config/command"
import { Fingerprint } from "@/util/fingerprint"
import { EventV2Bridge } from "@/event-v2-bridge"
import { TuiEvent } from "@/server/tui-event"
import { MCP } from "../mcp"
import { Skill } from "../skill"
import PROMPT_INITIALIZE from "./template/initialize.txt"
import PROMPT_REVIEW from "./template/review.txt"
import PROMPT_HANDOFF from "./template/prompt.txt"
import { LegacyEvent } from "@opencode-ai/schema/legacy-event"

type State = {
  // Built-in commands, command files, and skills.
  commands: Record<string, Info>
  // MCP prompts load in the background so a slow MCP connect never holds up the list; undefined until loaded.
  mcp: { commands?: Record<string, Info>; fiber: Fiber.Fiber<Record<string, Info>> }
  // Signature of command and skill files at load time; a mismatch on read triggers a rebuild.
  fingerprint: string
}

export const Event = {
  Executed: LegacyEvent.CommandExecuted,
}

export const Info = Schema.Struct({
  name: Schema.String,
  description: Schema.optional(Schema.String),
  agent: Schema.optional(Schema.String),
  model: Schema.optional(Schema.String),
  source: Schema.optional(Schema.Literals(["command", "mcp", "skill"])),
  // Server-side only (lazy MCP prompt promises, full skill bodies); `GET /command` leaves it out.
  template: Schema.optional(Schema.Unknown),
  subtask: Schema.optional(Schema.Boolean),
  whenBlank: Schema.optional(Schema.Literals(["ask", "send"])),
  hints: Schema.Array(Schema.String),
  aliases: Schema.optional(Schema.Array(Schema.String)),
}).annotate({ identifier: "Command" })

// Turn rules and suggestion eligibility stay server-side, outside `GET /command`.
export type Info = Omit<Schema.Schema.Type<typeof Info>, "template"> & {
  template: Promise<string> | string
  permission?: ConfigPermissionV1.Info
  toolHost?: ConfigCommandV1.ToolHost
  pushSession?: boolean
  suggest?: boolean
  // Runs for its own turn only and never becomes the active command (built-in /init and /prompt).
  oneShot?: boolean
}

export function hints(template: string) {
  const result: string[] = []
  const numbered = template.match(/\$\d+/g)
  if (numbered) {
    for (const match of [...new Set(numbered)].sort()) result.push(match)
  }
  if (template.includes("$ARGUMENTS")) result.push("$ARGUMENTS")
  return result
}

// Match [Image N] as single token, quoted strings, or non-space sequences
const argsRegex = /(?:\[Image\s+\d+\]|"[^"]*"|'[^']*'|[^\s"']+)/gi
const placeholderRegex = /\$(\d+)/g
const quoteTrimRegex = /^["']|["']$/g

// Fills `$1`..`$n` (the highest takes the rest of the arguments) and `$ARGUMENTS`. A template with neither
// placeholder gets the arguments appended. Shell substitution is left to the caller.
export function fill(template: string, input: string) {
  const args = (input.match(argsRegex) ?? []).map((arg) => arg.replace(quoteTrimRegex, ""))
  const placeholders = template.match(placeholderRegex) ?? []
  const last = Math.max(0, ...placeholders.map((item) => Number(item.slice(1))))
  const filled = template
    .replaceAll(placeholderRegex, (_, index) => {
      const position = Number(index)
      if (position - 1 >= args.length) return ""
      if (position === last) return args.slice(position - 1).join(" ")
      return args[position - 1]
    })
    .replaceAll("$ARGUMENTS", () => input)
  if (placeholders.length === 0 && !template.includes("$ARGUMENTS") && input.trim()) return filled + "\n\n" + input
  return filled
}

export const Default = {
  INIT: "init",
  REVIEW: "review",
  // The TUI copies this command's finished reply block (`tui/src/routes/session/handoffCopy.ts`).
  PROMPT: "prompt",
} as const

export interface Interface {
  readonly get: (name: string) => Effect.Effect<Info | undefined>
  readonly list: () => Effect.Effect<Info[]>
}

export class Service extends Context.Service<Service, Interface>()("@opencode/Command") {}

const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const config = yield* Config.Service
    const mcp = yield* MCP.Service
    const skill = yield* Skill.Service
    const events = yield* EventV2Bridge.Service

    // Skills also appear as commands, so their files count toward the command signature.
    const readFingerprint = Effect.fnUntraced(function* () {
      const dirs = yield* config.directories()
      const commands = yield* Effect.promise(() => ConfigCommand.fingerprint(dirs))
      return `${commands}\n${yield* skill.fingerprint()}`
    })

    const init = Effect.fn("Command.state")(function* (ctx: InstanceContext) {
      // Fingerprint before loading so an edit during the load is picked up by the next read.
      const fingerprint = yield* readFingerprint()
      const loaded = yield* config.commands()
      for (const diag of loaded.diagnostics) {
        yield* Effect.logWarning("invalid command file", { path: diag.path, message: diag.message })
        yield* events
          .publish(TuiEvent.ToastShow, {
            title: "Invalid command file",
            message: `${diag.path}\n${diag.message}`,
            variant: "warning",
            duration: 8000,
          })
          .pipe(Effect.ignore)
      }
      const bridge = yield* EffectBridge.make()
      const commands: Record<string, Info> = {}

      commands[Default.INIT] = {
        name: Default.INIT,
        whenBlank: "ask",
        suggest: false,
        description: "guided AGENTS.md setup",
        source: "command",
        get template() {
          return PROMPT_INITIALIZE.replace("${path}", ctx.worktree)
        },
        hints: hints(PROMPT_INITIALIZE),
        oneShot: true,
      }
      commands[Default.REVIEW] = {
        name: Default.REVIEW,
        whenBlank: "ask",
        suggest: false,
        description: "review changes [commit|branch|pr], defaults to uncommitted",
        source: "command",
        get template() {
          return PROMPT_REVIEW.replace("${path}", ctx.worktree)
        },
        subtask: true,
        hints: hints(PROMPT_REVIEW),
      }
      commands[Default.PROMPT] = {
        name: Default.PROMPT,
        whenBlank: "ask",
        suggest: false,
        description: "write a handoff prompt for a new session, copied when done",
        source: "command",
        template: PROMPT_HANDOFF,
        // Writing the prompt never changes files; reads stay allowed so cited paths can be checked.
        permission: { edit: "deny" },
        hints: hints(PROMPT_HANDOFF),
        oneShot: true,
      }

      for (const [name, command] of Object.entries(loaded.commands)) {
        commands[name] = {
          name,
          agent: command.agent,
          model: command.model,
          description: command.description,
          source: "command",
          get template() {
            return command.template
          },
          subtask: command.subtask,
          permission: command.permission,
          toolHost: command.toolHost,
          pushSession: command.pushSession,
          aliases: command.aliases,
          whenBlank: command.whenBlank ?? "ask",
          suggest: command.suggest ?? false,
          hints: hints(command.template),
        }
      }

      for (const item of yield* skill.all()) {
        if (commands[item.name]) continue
        const dir = item.location === "<built-in>" ? undefined : path.dirname(item.location)
        commands[item.name] = {
          name: item.name,
          description: item.description,
          source: "skill",
          whenBlank: "ask",
          suggest: false,
          get template() {
            if (!dir) return item.content
            return [
              item.content,
              "",
              `Base directory for this skill: ${dir}`,
              "Relative paths in this skill (e.g., scripts/, references/) are relative to this base directory.",
            ].join("\n")
          },
          toolHost: item.toolHost,
          hints: [],
        }
      }

      // Not awaited: the list must not wait for every MCP server to connect (up to 30 s each). Forked in this
      // state's scope, so a rebuild or instance disposal interrupts it.
      const mcpHolder = {} as State["mcp"]
      mcpHolder.fiber = yield* Effect.gen(function* () {
        const result: Record<string, Info> = {}
        for (const [name, prompt] of Object.entries(yield* mcp.prompts())) {
          result[name] = {
            name,
            source: "mcp",
            whenBlank: "ask",
            suggest: false,
            description: prompt.description,
            get template() {
              return bridge.promise(
                mcp
                  .getPrompt(
                    prompt.client,
                    prompt.name,
                    prompt.arguments
                      ? Object.fromEntries(prompt.arguments.map((argument, i) => [argument.name, `$${i + 1}`]))
                      : {},
                  )
                  .pipe(
                    Effect.map(
                      (template) =>
                        template?.messages
                          .map((message) => (message.content.type === "text" ? message.content.text : ""))
                          .join("\n") || "",
                    ),
                  ),
              )
            },
            hints: prompt.arguments?.map((_, i) => `$${i + 1}`) ?? [],
          }
        }
        mcpHolder.commands = result
        return result
      }).pipe(
        Effect.catchCause((cause) =>
          Cause.hasInterruptsOnly(cause)
            ? Effect.failCause(cause)
            : Effect.logWarning("failed to load MCP prompt commands", { cause: Cause.pretty(cause) }).pipe(
                Effect.andThen(Effect.sync(() => (mcpHolder.commands = {}))),
              ),
        ),
        Effect.forkScoped,
      )

      return {
        commands,
        mcp: mcpHolder,
        fingerprint,
      }
    })

    const state = yield* InstanceState.make<State>((ctx) => init(ctx))

    // Command files are hot-reloaded: rebuild when any command file was added, changed, or removed.
    const current = Fingerprint.reloading(state, readFingerprint())

    const get = Effect.fn("Command.get")(function* (name: string) {
      const s = yield* current()
      if (s.commands[name]) return s.commands[name]
      // An MCP prompt typed right after launch waits for the background load.
      return (s.mcp.commands ?? (yield* Fiber.join(s.mcp.fiber)))[name]
    })

    const list = Effect.fn("Command.list")(function* () {
      const s = yield* current()
      return [...Object.values(s.commands), ...Object.values(s.mcp.commands ?? {})]
    })

    return Service.of({ get, list })
  }),
)

export const node = LayerNode.make({
  service: Service,
  layer: layer,
  deps: [Config.node, MCP.node, Skill.node, EventV2Bridge.node],
})

export * as Command from "."
