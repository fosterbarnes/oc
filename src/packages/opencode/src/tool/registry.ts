import { LayerNode } from "@opencode-ai/core/effect/layer-node"
import { httpClient } from "@opencode-ai/core/effect/app-node-platform"
import { Ripgrep } from "@opencode-ai/core/ripgrep"
import { PlanExitTool } from "./plan"
import { ModeSwitchTool } from "./modeSwitch"
import { Command } from "@/command"
import { SessionCompleteTool } from "./sessionComplete"
import { SessionFailedTool } from "./sessionFailed"
import { SessionTailTool } from "./sessionTail"
import { SessionRenameTool } from "./sessionRename"
import { ClipboardTool } from "./clipboard"
import { ModelsTool } from "./models"
import { RunAfterTurnTool } from "./runAfterTurn"
import { TimeTool } from "./time"
import { ScheduleCancelTool, ScheduleListTool, SchedulePromptTool } from "./schedule"
import { Session } from "@/session/session"
import { Git } from "@/git"
import { QuestionTool } from "./question"
import { ShellTool } from "./shell"
import { BgKillTool, BgStatusTool } from "./shellJobs"
import { ShellJobs } from "@/background/shellJobs"
import { EditTool } from "./edit"
import { GlobTool } from "./glob"
import { GrepTool } from "./grep"
import { ReadTool } from "./read"
import { TaskTool } from "./task"
import { TaskCancelTool } from "./taskCancel"
import { Database } from "@opencode-ai/core/database/database"
import { TodoWriteTool } from "./todo"
import { WebFetchTool } from "./webfetch"
import { WriteTool } from "./write"
import { RenameFileTool } from "./renameFile"
import { InvalidTool } from "./invalid"
import { SkillTool } from "./skill"
import * as Tool from "./tool"
import { Config } from "@/config/config"
import { ConfigV1 } from "@opencode-ai/core/v1/config/config"
import { type ToolContext as PluginToolContext, type ToolDefinition } from "@opencode-ai/plugin"
import type { JSONSchema7, JSONSchema7Definition } from "@ai-sdk/provider"
import { Schema } from "effect"
import z from "zod"
import { Plugin } from "../plugin"
import { Provider } from "@/provider/provider"

import { WebSearchTool } from "./websearch"
import { JEV_TOOL_IDS, JevAskTool, JevCheckTool, JevClassifyTool, JevRankTool, JevScoreTool } from "./jev"
import { apiKey } from "./jevClient"
import {
  CUA_TOOL_IDS,
  CuaActTool,
  CuaCloseTool,
  CuaLaunchTool,
  CuaObserveTool,
  CuaRawTool,
  CuaTakeoverTool,
  CuaVerifyTool,
  CuaWindowsTool,
} from "./cua"
import { CuaDriver } from "./cuaDriver"
import { LspTool } from "./lsp"
import * as Truncate from "./truncate"
import { ApplyPatchTool } from "./apply_patch"
import { Patch } from "../patch"
import { Glob } from "@opencode-ai/core/util/glob"
import path from "path"
import { pathToFileURL } from "url"
import { Effect, Layer, Context } from "effect"
import { ChildProcessSpawner } from "effect/unstable/process/ChildProcessSpawner"
import { CrossSpawnSpawner } from "@opencode-ai/core/cross-spawn-spawner"
import { Format } from "../format"
import { InstanceState } from "@/effect/instance-state"
import { EffectBridge } from "@/effect/bridge"
import { Question } from "../question"
import { Todo } from "../session/todo"
import { LSP } from "@/lsp/lsp"
import { Instruction } from "../session/instruction"
import { FSUtil } from "@opencode-ai/core/fs-util"
import { EventV2Bridge } from "@/event-v2-bridge"
import { Agent } from "../agent/agent"
import { Skill } from "../skill"
import { Permission } from "@/permission"
import { BackgroundJob } from "@/background/job"
import { RuntimeFlags } from "@/effect/runtime-flags"
import { ProviderV2 } from "@opencode-ai/core/provider"
import { ModelV2 } from "@opencode-ai/core/model"
import { MCP } from "@/mcp"
import { PermissionV1 } from "@opencode-ai/core/v1/permission"
import { McpCatalog } from "@/mcp/catalog"
import { SubagentRef } from "@/agent/subagentRef"
import { isClaudeCodeProvider } from "@/provider/claude-code/shared"

export function webSearchEnabled(
  providerID: ProviderV2.ID,
  flags = { exa: false, parallel: false },
  configured?: ConfigV1.Info["websearch"],
) {
  if (configured === false) return false
  if (configured?.provider) return true
  return (
    providerID === ProviderV2.ID.opencode ||
    providerID === ProviderV2.ID.make("opencode-go") ||
    flags.exa ||
    flags.parallel
  )
}

type TaskDef = Tool.InferDef<typeof TaskTool>
type ReadDef = Tool.InferDef<typeof ReadTool>

type State = {
  custom: Tool.Def[]
  builtin: Tool.Def[]
  task: TaskDef
  read: ReadDef
}

export interface Interface {
  readonly ids: () => Effect.Effect<string[]>
  readonly all: () => Effect.Effect<Tool.Def[]>
  readonly named: () => Effect.Effect<{ task: TaskDef; read: ReadDef }>
  readonly tools: (model: {
    providerID: ProviderV2.ID
    modelID: ModelV2.ID
    agent: Agent.Info
    permission?: PermissionV1.Ruleset
  }) => Effect.Effect<Tool.Def[]>
}

export class Service extends Context.Service<Service, Interface>()("@opencode/ToolRegistry") {}

const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const config = yield* Config.Service
    const plugin = yield* Plugin.Service
    const agents = yield* Agent.Service
    const truncate = yield* Truncate.Service
    const flags = yield* RuntimeFlags.Service
    const mcp = yield* MCP.Service
    const commands = yield* Command.Service

    const invalid = yield* InvalidTool
    const task = yield* TaskTool
    const taskCancel = yield* TaskCancelTool
    const read = yield* ReadTool
    const question = yield* QuestionTool
    const todo = yield* TodoWriteTool
    const lsptool = yield* LspTool
    const plan = yield* PlanExitTool
    const modeSwitch = yield* ModeSwitchTool
    const sessionComplete = yield* SessionCompleteTool
    const sessionFailed = yield* SessionFailedTool
    const sessionTail = yield* SessionTailTool
    const sessionRename = yield* SessionRenameTool
    const clipboard = yield* ClipboardTool
    const models = yield* ModelsTool
    const runAfterTurn = yield* RunAfterTurnTool
    const time = yield* TimeTool
    const schedulePrompt = yield* SchedulePromptTool
    const scheduleList = yield* ScheduleListTool
    const scheduleCancel = yield* ScheduleCancelTool
    const webfetch = yield* WebFetchTool
    const websearch = yield* WebSearchTool
    const jevClassify = yield* JevClassifyTool
    const jevCheck = yield* JevCheckTool
    const jevScore = yield* JevScoreTool
    const jevRank = yield* JevRankTool
    const jevAsk = yield* JevAskTool
    const cuaWindows = yield* CuaWindowsTool
    const cuaLaunch = yield* CuaLaunchTool
    const cuaObserve = yield* CuaObserveTool
    const cuaAct = yield* CuaActTool
    const cuaVerify = yield* CuaVerifyTool
    const cuaClose = yield* CuaCloseTool
    const cuaTakeover = yield* CuaTakeoverTool
    const cuaRaw = yield* CuaRawTool
    const shell = yield* ShellTool
    const bgStatus = yield* BgStatusTool
    const bgKill = yield* BgKillTool
    const globtool = yield* GlobTool
    const writetool = yield* WriteTool
    const renameFile = yield* RenameFileTool
    const edit = yield* EditTool
    const greptool = yield* GrepTool
    const patchtool = yield* ApplyPatchTool
    const skilltool = yield* SkillTool
    const agent = yield* Agent.Service
    const codeMode = flags.experimentalCodeMode ? yield* Effect.promise(() => import("./code-mode")) : undefined
    const codeModeTool = codeMode ? yield* codeMode.CodeModeTool : undefined

    const state = yield* InstanceState.make<State>(
      Effect.fn("ToolRegistry.state")(function* (ctx) {
        const custom: Tool.Def[] = []

        function fromPlugin(id: string, def: ToolDefinition): Tool.Def {
          // Plugin tools still expose Zod args publicly; keep that compatibility
          // boxed at the registry boundary and give the LLM the original JSON Schema.
          // Normalize missing args to `{}` once - pre-1.14.49 the code was
          // `z.object(def.args)` and Zod silently tolerated undefined (#27451, #27630).
          const args = def.args ?? {}
          const entries = Object.entries(args)
          const allZod = entries.every((entry) => isZodType(entry[1]))
          const zodParams = allZod ? z.object(args) : undefined
          const jsonSchema = zodParams ? zodJsonSchema(zodParams) : legacyJsonSchema(entries)
          const parameters = zodParams
            ? Schema.declare<unknown>((u): u is unknown => zodParams.safeParse(u).success)
            : Schema.Unknown
          return {
            id,
            parameters,
            jsonSchema,
            description: def.description,
            execute: (args, toolCtx) =>
              Effect.gen(function* () {
                yield* toolCtx.ask({ permission: id, patterns: ["*"], always: ["*"], metadata: {} })
                // Bridge the host's Effect-based `ask` into a Promise-returning
                // function for the plugin to make sure context persists
                const bridge = yield* EffectBridge.make()
                const pluginCtx: PluginToolContext = {
                  ...toolCtx,
                  ask: (req) => bridge.promise(toolCtx.ask(req)),
                  directory: ctx.directory,
                  worktree: ctx.worktree,
                }
                const result = yield* Effect.promise(() => def.execute(args as any, pluginCtx))
                const output = typeof result === "string" ? result : result.output
                const metadata = typeof result === "string" ? {} : (result.metadata ?? {})
                const attachments = typeof result === "string" ? undefined : result.attachments
                const info = yield* agent.get(toolCtx.agent)
                const out = yield* truncate.output(output, {}, info)
                return {
                  title: typeof result === "string" ? "" : (result.title ?? ""),
                  output: out.truncated ? out.content : output,
                  attachments,
                  metadata: {
                    ...metadata,
                    truncated: out.truncated,
                    ...(out.truncated && { outputPath: out.outputPath }),
                  },
                }
              }).pipe(
                Effect.withSpan("Tool.execute", {
                  attributes: {
                    "tool.name": id,
                    "session.id": toolCtx.sessionID,
                    "message.id": toolCtx.messageID,
                    ...(toolCtx.callID ? { "tool.call_id": toolCtx.callID } : {}),
                  },
                }),
              ),
          }
        }

        const dirs = yield* config.directories()
        const matches = dirs.flatMap((dir) =>
          Glob.scanSync("{tool,tools}/*.{js,ts}", { cwd: dir, absolute: true, dot: true, symlink: true }),
        )
        if (matches.length) yield* config.waitForDependencies()
        for (const match of matches) {
          const namespace = path.basename(match, path.extname(match))
          // `match` is an absolute filesystem path from `Glob.scanSync(..., { absolute: true })`.
          // Import it as `file://` so Node on Windows accepts the dynamic import.
          const mod = yield* Effect.promise(() => import(pathToFileURL(match).href))
          for (const [id, def] of Object.entries(mod)) {
            if (!isPluginTool(def)) continue
            custom.push(fromPlugin(id === "default" ? namespace : `${namespace}_${id}`, def))
          }
        }

        const plugins = yield* plugin.list()
        for (const p of plugins) {
          for (const [id, def] of Object.entries(p.tool ?? {})) {
            custom.push(fromPlugin(id, def))
          }
        }

        yield* config.get()
        const questionEnabled = ["app", "cli", "desktop"].includes(flags.client) || flags.enableQuestionTool

        const tool = yield* Effect.all({
          invalid: Tool.init(invalid),
          shell: Tool.init(shell),
          bgStatus: Tool.init(bgStatus),
          bgKill: Tool.init(bgKill),
          read: Tool.init(read),
          glob: Tool.init(globtool),
          grep: Tool.init(greptool),
          edit: Tool.init(edit),
          write: Tool.init(writetool),
          renameFile: Tool.init(renameFile),
          task: Tool.init(task),
          taskCancel: Tool.init(taskCancel),
          fetch: Tool.init(webfetch),
          todo: Tool.init(todo),
          search: Tool.init(websearch),
          jevClassify: Tool.init(jevClassify),
          jevCheck: Tool.init(jevCheck),
          jevScore: Tool.init(jevScore),
          jevRank: Tool.init(jevRank),
          jevAsk: Tool.init(jevAsk),
          cuaWindows: Tool.init(cuaWindows),
          cuaLaunch: Tool.init(cuaLaunch),
          cuaObserve: Tool.init(cuaObserve),
          cuaAct: Tool.init(cuaAct),
          cuaVerify: Tool.init(cuaVerify),
          cuaClose: Tool.init(cuaClose),
          cuaTakeover: Tool.init(cuaTakeover),
          cuaRaw: Tool.init(cuaRaw),
          skill: Tool.init(skilltool),
          patch: Tool.init(patchtool),
          question: Tool.init(question),
          lsp: Tool.init(lsptool),
          plan: Tool.init(plan),
          modeSwitch: Tool.init(modeSwitch),
          sessionComplete: Tool.init(sessionComplete),
          sessionFailed: Tool.init(sessionFailed),
          sessionTail: Tool.init(sessionTail),
          sessionRename: Tool.init(sessionRename),
          clipboard: Tool.init(clipboard),
          models: Tool.init(models),
          runAfterTurn: Tool.init(runAfterTurn),
          time: Tool.init(time),
          schedulePrompt: Tool.init(schedulePrompt),
          scheduleList: Tool.init(scheduleList),
          scheduleCancel: Tool.init(scheduleCancel),
          ...(codeModeTool ? { execute: Tool.init(codeModeTool) } : {}),
        })

        return {
          custom,
          builtin: [
            tool.invalid,
            ...(questionEnabled ? [tool.question] : []),
            ...(questionEnabled ? [tool.modeSwitch] : []),
            tool.shell,
            tool.bgStatus,
            tool.bgKill,
            tool.read,
            tool.glob,
            tool.grep,
            tool.edit,
            tool.write,
            tool.renameFile,
            tool.task,
            tool.taskCancel,
            tool.models,
            tool.sessionComplete,
            tool.sessionFailed,
            tool.sessionTail,
            tool.sessionRename,
            tool.clipboard,
            tool.runAfterTurn,
            tool.time,
            tool.schedulePrompt,
            tool.scheduleList,
            tool.scheduleCancel,
            tool.fetch,
            tool.todo,
            tool.search,
            tool.jevClassify,
            tool.jevCheck,
            tool.jevScore,
            tool.jevRank,
            tool.jevAsk,
            tool.cuaWindows,
            tool.cuaLaunch,
            tool.cuaObserve,
            tool.cuaAct,
            tool.cuaVerify,
            tool.cuaClose,
            tool.cuaTakeover,
            tool.cuaRaw,
            tool.skill,
            tool.patch,
            ...(tool.execute ? [tool.execute] : []),
            ...(flags.experimentalLspTool ? [tool.lsp] : []),
            ...(flags.experimentalPlanMode && flags.client === "cli" ? [tool.plan] : []),
          ],
          task: tool.task,
          read: tool.read,
        }
      }),
    )

    const all: Interface["all"] = Effect.fn("ToolRegistry.all")(function* () {
      const s = yield* InstanceState.get(state)
      const cfg = yield* config.get()
      return [...s.builtin, ...s.custom].filter((tool) => cfg.todos === true || tool.id !== TodoWriteTool.id)
    })

    const ids: Interface["ids"] = Effect.fn("ToolRegistry.ids")(function* () {
      return (yield* all()).map((tool) => tool.id)
    })

    const describeTask = Effect.fn("ToolRegistry.describeTask")(function* (
      agent: Agent.Info,
      permission: PermissionV1.Ruleset = [],
    ) {
      const items = (yield* agents.list()).filter((item) => item.mode !== "primary")
      const filtered = items.filter(
        (item) => Permission.evaluate("task", item.name, agent.permission, permission).action !== "deny",
      )
      // An entry whose levels are all off or manual stays dispatchable by name but is not advertised.
      const list = filtered
        .filter((item) => !item.reasoning || SubagentRef.listed(item.reasoning).length > 0)
        .toSorted((a, b) => a.name.localeCompare(b.name))
      const description = list
        .map((item) => {
          const blurb = item.description ?? "This subagent should only be called manually by the user."
          const levels = SubagentRef.listed(item.reasoning)
          return `- ${item.name}: ${levels.length ? `reasoning ${levels.join("|")}. ` : ""}${blurb}`
        })
        .join("\n")
      return [
        "Available agent types and the tools they have access to:",
        ...(list.some((item) => item.reasoning) ? [SubagentRef.FORMAT_HINT] : []),
        description,
      ].join("\n")
    })

    const describeCodeMode = Effect.fn("ToolRegistry.describeCodeMode")(function* (input: {
      agent: Agent.Info
      permission?: PermissionV1.Ruleset
    }) {
      if (!codeMode) return
      const ruleset = Permission.merge(input.agent.permission, input.permission ?? [])
      const tools = Permission.visibleTools(yield* mcp.tools(), ruleset)
      if (Object.keys(tools).length === 0) return
      return codeMode.describeCatalog(tools, Object.keys(yield* mcp.clients()).map(McpCatalog.sanitize))
    })

    const tools: Interface["tools"] = Effect.fn("ToolRegistry.tools")(function* (input) {
      const cfg = yield* config.get()
      const filtered = (yield* all()).filter((tool) => {
        if (tool.id === WebSearchTool.id) {
          return webSearchEnabled(
            input.providerID,
            { exa: flags.enableExa, parallel: flags.enableParallel },
            cfg.websearch,
          )
        }

        // Without a key every jev call would fail, so the tools stay hidden.
        if (JEV_TOOL_IDS.has(tool.id)) return apiKey() !== undefined
        // Same for cua: hidden until cua-driver is installed (resolved once per process).
        if (CUA_TOOL_IDS.has(tool.id)) return CuaDriver.driverPath() !== undefined
        // Catch-up for a Claude Code conversation that lacks turns oc shows; other models get the whole session.
        if (tool.id === SessionTailTool.id) return isClaudeCodeProvider(input.providerID)

        const usePatch = Patch.usesApplyPatch(input.modelID)
        if (tool.id === ApplyPatchTool.id) return usePatch
        if (tool.id === EditTool.id || tool.id === WriteTool.id) return !usePatch

        return true
      })

      const codeModeDescription = filtered.some((tool) => tool.id === "execute")
        ? yield* describeCodeMode(input)
        : undefined
      const visible = filtered.filter((tool) => tool.id !== "execute" || codeModeDescription)

      return yield* Effect.forEach(
        visible,
        Effect.fnUntraced(function* (tool: Tool.Def) {
          const output = {
            description: tool.description,
            parameters: tool.parameters,
            jsonSchema: tool.jsonSchema,
          }
          yield* plugin.trigger("tool.definition", { toolID: tool.id }, output)
          const jsonSchema =
            output.parameters === tool.parameters || output.jsonSchema !== tool.jsonSchema
              ? output.jsonSchema
              : undefined
          return {
            id: tool.id,
            description: [
              output.description,
              tool.id === TaskTool.id ? yield* describeTask(input.agent, input.permission) : undefined,
              tool.id === ModeSwitchTool.id
                ? [
                    ...(yield* commands.list())
                      .filter((command) => command.suggest)
                      .map((command) => `- ${command.name}: ${command.description ?? ""}`),
                    "- none: leave the active command; default agent rules.",
                  ].join("\n")
                : undefined,
              tool.id === "execute" ? codeModeDescription : undefined,
            ]
              .filter(Boolean)
              .join("\n"),
            parameters: output.parameters,
            jsonSchema,
            execute: tool.execute,
            formatValidationError: tool.formatValidationError,
          }
        }),
        { concurrency: "unbounded" },
      )
    })

    const named: Interface["named"] = Effect.fn("ToolRegistry.named")(function* () {
      const s = yield* InstanceState.get(state)
      return { task: s.task, read: s.read }
    })

    return Service.of({ ids, all, named, tools })
  }),
)

function isZodType(value: unknown): value is z.ZodType {
  return typeof value === "object" && value !== null && "_zod" in value
}

function isPluginTool(value: unknown): value is ToolDefinition {
  return typeof value === "object" && value !== null && "args" in value && "description" in value && "execute" in value
}

function isJsonSchemaDefinition(value: unknown): value is JSONSchema7Definition {
  return typeof value === "boolean" || (typeof value === "object" && value !== null && !Array.isArray(value))
}

function legacyJsonSchema(entries: [string, unknown][]): JSONSchema7 {
  const properties = Object.fromEntries(
    entries.filter((entry): entry is [string, JSONSchema7Definition] => isJsonSchemaDefinition(entry[1])),
  )
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
  }
}

function zodJsonSchema(schema: z.ZodType): JSONSchema7 {
  const result = normalizeZodJsonSchema(z.toJSONSchema(schema, { io: "input", metadata: zodMetadataRegistry(schema) }))
  if (!isJsonSchemaObject(result)) throw new Error("plugin tool Zod schema produced a non-object JSON Schema")
  const { $defs, ...rest } = result
  return (
    $defs && isJsonSchemaObject($defs) ? { ...rest, definitions: $defs as JSONSchema7["definitions"] } : rest
  ) as JSONSchema7
}

function zodMetadataRegistry(schema: z.ZodType) {
  const registry = z.registry<Record<string, unknown>>()
  const seen = new WeakSet<object>()
  const collect = (value: unknown) => {
    if (typeof value !== "object" || value === null) return
    if (seen.has(value)) return
    seen.add(value)

    if (isZodType(value)) {
      const metadata = typeof value.meta === "function" ? value.meta() : undefined
      const description = typeof value.description === "string" ? value.description : undefined
      const merged = {
        ...(metadata && typeof metadata === "object" ? metadata : {}),
        ...(description ? { description } : {}),
      }
      if (Object.keys(merged).length) registry.add(value, merged)
      collect(value._zod.def)
      return
    }

    for (const item of Object.values(value)) collect(item)
  }
  collect(schema)
  return registry
}

function normalizeZodJsonSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => normalizeZodJsonSchema(item))
  if (typeof value !== "object" || value === null) return value
  return Object.fromEntries(
    Object.entries(value)
      .filter((entry) =>
        (entry[0] === "exclusiveMaximum" || entry[0] === "exclusiveMinimum") && typeof entry[1] === "boolean"
          ? false
          : true,
      )
      .map(([key, item]) => [key, normalizeZodJsonSchema(item)]),
  )
}

function isJsonSchemaObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export const node = LayerNode.make({
  service: Service,
  layer,
  deps: [
    Config.node,
    Command.node,
    Plugin.node,
    Question.node,
    Todo.node,
    Agent.node,
    Skill.node,
    Session.node,
    Git.node,
    BackgroundJob.node,
    ShellJobs.node,
    Provider.node,
    LSP.node,
    Instruction.node,
    FSUtil.node,
    EventV2Bridge.node,
    httpClient,
    CrossSpawnSpawner.node,
    Format.node,
    Truncate.node,
    RuntimeFlags.node,
    MCP.node,
    Database.node,
    Ripgrep.node,
  ],
})

export * as ToolRegistry from "./registry"
