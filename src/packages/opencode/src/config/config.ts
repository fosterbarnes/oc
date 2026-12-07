import { LayerNode } from "@opencode-ai/core/effect/layer-node"
import { httpClient } from "@opencode-ai/core/effect/app-node-platform"
import { serviceUse } from "@opencode-ai/core/effect/service-use"
import path from "path"
import { pathToFileURL } from "url"
import os from "os"
import { isDeepStrictEqual } from "util"
import { mergeDeep } from "remeda"
import { Global } from "@opencode-ai/core/global"
import fsNode from "fs/promises"
import { Flag } from "@opencode-ai/core/flag/flag"
import { Auth } from "../auth"
import { Env } from "../env"
import { applyEdits, modify, parse } from "jsonc-parser"
import { InstallationLocal, InstallationVersion } from "@opencode-ai/core/installation/version"
import { existsSync } from "fs"
import { Account } from "@/account/account"
import { isRecord } from "@/util/record"
import type { ConsoleState } from "@opencode-ai/core/v1/config/console-state"
import { FSUtil } from "@opencode-ai/core/fs-util"
import { InstanceState } from "@/effect/instance-state"
import { Context, Duration, Effect, Exit, Fiber, Layer, Option, Schema, ScopedCache } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/unstable/http"
import { EffectFlock } from "@opencode-ai/core/util/effect-flock"
import { applyTimeZone } from "@opencode-ai/core/util/timeZone"
import { containsPath, type InstanceContext } from "../project/instance-context"
import { ConfigV1 } from "@opencode-ai/core/v1/config/config"
import { RemoteAuthError } from "@opencode-ai/core/v1/config/error"
import { ConfigPermissionV1 } from "@opencode-ai/core/v1/config/permission"
import { ConfigPluginV1 } from "@opencode-ai/core/v1/config/plugin"
import { ConfigAgent } from "./agent"
import { ConfigCommand } from "./command"
import { ConfigManaged } from "./managed"
import { ConfigParse } from "./parse"
import { ConfigPaths } from "./paths"
import { ConfigPlugin } from "./plugin"
import { ConfigVariable } from "./variable"
import { ConfigV2Compat } from "./v2-compat"
import { Npm } from "@opencode-ai/core/npm"
import { withTransientReadRetry } from "@/util/effect-http-client"

// Custom merge function that concatenates array fields instead of replacing them
// Keep remeda's deep conditional merge type out of hot config-loading paths; TS profiling showed it dominates here.
function mergeConfig(target: Info, source: Info): Info {
  return mergeDeep(target, source) as Info
}

function mergeConfigConcatArrays(target: Info, source: Info): Info {
  const merged = mergeConfig(target, source)
  if (target.instructions && source.instructions) {
    merged.instructions = Array.from(new Set([...target.instructions, ...source.instructions]))
  }
  return merged
}

function normalizeLoadedConfig(data: unknown) {
  if (!isRecord(data)) return data
  const copy = { ...data }
  const hadLegacy = "theme" in copy || "keybinds" in copy || "tui" in copy
  if (!hadLegacy) return copy
  delete copy.theme
  delete copy.keybinds
  delete copy.tui
  return copy
}

function isFoldedPlugin(spec: ConfigPluginV1.Spec): boolean {
  const value = ConfigPlugin.pluginSpecifier(spec).replaceAll("\\", "/").toLowerCase()
  return (
    // Cursor support was removed; these stay so old configs never load the third-party Cursor plugin.
    value.includes("cursor-opencode-provider@0.6.2") ||
    value.includes("opencursor/opencode-plugin.ts") ||
    // Claude Code is built in now; a leftover plugin entry would register its hooks twice.
    value.includes("opencode-claude-code-plugin")
  )
}

async function migrateFoldedPlugins(filepath: string) {
  if (!existsSync(filepath) || !path.extname(filepath)) return
  const text = await fsNode.readFile(filepath, "utf8")
  const data = parse(text) as { plugin?: unknown }
  if (Array.isArray(data.plugin)) {
    const next = data.plugin.filter((spec) => {
      if (typeof spec !== "string" && !Array.isArray(spec)) return true
      return !isFoldedPlugin(spec as ConfigPluginV1.Spec)
    })
    if (next.length === data.plugin.length) return
    await fsNode.writeFile(
      filepath,
      applyEdits(
        text,
        modify(text, ["plugin"], next.length ? next : undefined, {
          formattingOptions: { insertSpaces: true, tabSize: 2 },
        }),
      ),
    )
    return
  }
  if (typeof data.plugin !== "string" || !isFoldedPlugin(data.plugin)) return
  await fsNode.writeFile(
    filepath,
    applyEdits(text, modify(text, ["plugin"], undefined, { formattingOptions: { insertSpaces: true, tabSize: 2 } })),
  )
}

const substituteWellKnownRemoteConfig = Effect.fnUntraced(function* (input: {
  value: unknown
  dir: string
  source: string
  env: Record<string, string>
}) {
  if (!isRecord(input.value) || typeof input.value.url !== "string") return undefined

  const substitute = (text: string) =>
    ConfigVariable.substitute({ text, type: "virtual", dir: input.dir, source: input.source, env: input.env })
  const url = yield* substitute(input.value.url)
  const headers = isRecord(input.value.headers)
    ? Object.fromEntries(
        yield* Effect.forEach(
          Object.entries(input.value.headers).filter(
            (entry): entry is [string, string] => typeof entry[1] === "string",
          ),
          ([key, value]) => Effect.map(substitute(value), (text) => [key, text] as const),
        ),
      )
    : undefined

  return { url, headers }
})

async function resolveLoadedPlugins<T extends { plugin?: ConfigPluginV1.Spec[] }>(config: T, filepath: string) {
  if (!config.plugin) return config
  for (let i = 0; i < config.plugin.length; i++) {
    // Normalize path-like plugin specs while we still know which config file declared them.
    // This prevents `./plugin.ts` from being reinterpreted relative to some later merge location.
    config.plugin[i] = await ConfigPlugin.resolvePluginSpec(config.plugin[i], filepath)
  }
  return config
}

type Info = ConfigV1.Info & {
  // plugin_origins is derived state, not a persisted config field. It keeps each winning plugin spec together
  // with the file and scope it came from so later runtime code can make location-sensitive decisions.
  plugin_origins?: ConfigPlugin.Origin[]
  // Optional override for the markdown file holding subagent entries (YAML-frontmatter agents: map).
  subagentFile?: string
}

const InfoSchema = Schema.Struct({ ...ConfigV1.Info.fields, subagentFile: Schema.optional(Schema.String) })

type MarkdownLayer<T> = { directory?: string; value: T | string }

type State = {
  config: Info
  directories: string[]
  // Command sources in merge order: inline config records, or config dirs rescanned on every commands() call.
  commandLayers: MarkdownLayer<NonNullable<Info["command"]>>[]
  // Agent sources in the same merge order: inline config records, or config dirs rescanned on every agents() call.
  agentLayers: MarkdownLayer<NonNullable<Info["agent"]>>[]
  // Independent pre-plugin snapshot, including nested fields that config hooks can mutate in place.
  agentSnapshot: NonNullable<Info["agent"]>
  deps: Fiber.Fiber<void>[]
  consoleState: ConsoleState
}

export interface Interface {
  readonly get: () => Effect.Effect<Info>
  readonly getGlobal: () => Effect.Effect<Info>
  readonly getConsoleState: () => Effect.Effect<ConsoleState>
  readonly update: (config: Info) => Effect.Effect<void>
  readonly updateGlobal: (config: Info) => Effect.Effect<{ info: Info; changed: boolean }>
  readonly invalidate: () => Effect.Effect<void>
  readonly preflight: (ctx: InstanceContext) => Effect.Effect<void>
  readonly directories: () => Effect.Effect<string[]>
  readonly commands: () => Effect.Effect<{
    commands: NonNullable<Info["command"]>
    diagnostics: ConfigCommand.Diagnostic[]
  }>
  readonly agents: () => Effect.Effect<{
    agents: NonNullable<Info["agent"]>
    diagnostics: ConfigAgent.AgentDiagnostic[]
  }>
  readonly waitForDependencies: () => Effect.Effect<void>
}

export class Service extends Context.Service<Service, Interface>()("@opencode/Config") {}

export const use = serviceUse(Service)

// Compaction is read at runtime; changing it must not tear down provider/session state.
export function isCompactionUpdate(config: Info) {
  return Object.keys(config).every((key) => key === "compaction")
}

function globalConfigFile() {
  const candidates = ["opencode.jsonc", "opencode.json", "config.json"].map((file) =>
    path.join(Global.Path.config, file),
  )
  for (const file of candidates) {
    if (existsSync(file)) return file
  }
  return candidates[0]
}

function patchJsonc(input: string, patch: unknown, path: string[] = []): string {
  if (!isRecord(patch)) {
    const edits = modify(input, path, patch, {
      formattingOptions: {
        insertSpaces: true,
        tabSize: 2,
      },
    })
    return applyEdits(input, edits)
  }

  return Object.entries(patch).reduce((result, [key, value]) => patchJsonc(result, value, [...path, key]), input)
}

function writable(info: Info) {
  const { plugin_origins: _plugin_origins, ...next } = info
  return next
}

function writableGlobal(info: Info) {
  const next = writable(info)
  // When a user changes config from a value back to default in the Desktop app, we don't want to leave a blank `"shell": "",` key
  const shell = "shell" in next && next.shell === "" ? { shell: undefined } : {}
  // Same for an agent's reasoning effort: "" (TUI Subagents menu "Auto") removes the variant key
  const agent = next.agent && {
    agent: Object.fromEntries(
      Object.entries(next.agent).map(([name, item]) => [
        name,
        item?.variant === "" ? { ...item, variant: undefined } : item,
      ]),
    ),
  }
  return { ...next, ...shell, ...agent }
}

const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const fs = yield* FSUtil.Service
    const authSvc = yield* Auth.Service
    const accountSvc = yield* Account.Service
    const env = yield* Env.Service
    const npmSvc = yield* Npm.Service
    const http = yield* HttpClient.HttpClient

    const readConfigFile = (filepath: string) => fs.readFileStringSafe(filepath).pipe(Effect.orDie)

    const decodeConfig = Effect.fnUntraced(function* (input: unknown, source: string) {
      const result = ConfigV2Compat.lower(normalizeLoadedConfig(input), source)
      yield* Effect.forEach(result.diagnostics, (diagnostic) =>
        Effect.logWarning("configuration compatibility diagnostic", {
          source,
          path: diagnostic.path,
          kind: diagnostic.kind,
          action: diagnostic.message,
        }),
      )
      return ConfigParse.schema(InfoSchema, result.value, source)
    })

    const fetchRemoteJson = Effect.fnUntraced(function* <S extends Schema.Top>(
      url: string,
      headers: Record<string, string> | undefined,
      schema: S,
      loginOrigin: string,
    ) {
      const response = yield* HttpClient.filterStatusOk(withTransientReadRetry(http))
        .execute(
          HttpClientRequest.get(url).pipe(HttpClientRequest.acceptJson, HttpClientRequest.setHeaders(headers ?? {})),
        )
        .pipe(
          Effect.catch((error) => Effect.die(new Error(`failed to fetch remote config from ${url}: ${String(error)}`))),
        )
      const body = yield* response.text.pipe(
        Effect.catch((error) => Effect.die(new Error(`failed to read remote config from ${url}: ${String(error)}`))),
      )
      // An auth proxy can answer with an HTML login page at HTTP 200 (passes filterStatusOk); treat it as a re-auth error, not a decode failure.
      const contentType = (response.headers["content-type"] ?? "").toLowerCase()
      if (contentType.includes("html") || /^\s*<!doctype|^\s*<html/i.test(body)) {
        return yield* Effect.die(new RemoteAuthError({ url: loginOrigin, remote: url }))
      }
      return yield* Schema.decodeEffect(Schema.fromJsonString(schema))(body).pipe(
        Effect.catch((error) => Effect.die(new Error(`failed to decode remote config from ${url}: ${String(error)}`))),
      )
    })

    const loadConfig = Effect.fnUntraced(function* (
      text: string,
      options: { path: string } | { dir: string; source: string },
      env?: Record<string, string>,
    ) {
      const source = "path" in options ? options.path : options.source
      const expanded = yield* ConfigVariable.substitute(
        "path" in options
          ? { text, type: "path", path: options.path, env }
          : { text, type: "virtual", ...options, env },
      )
      const parsed = ConfigParse.jsonc(expanded, source)
      const data = yield* decodeConfig(parsed, source)
      if (!("path" in options)) return data

      yield* Effect.promise(() => resolveLoadedPlugins(data, options.path))
      if (!data.$schema) {
        data.$schema = "https://opencode.ai/config.json"
        const updated = text.replace(/^\s*\{/, '{\n  "$schema": "https://opencode.ai/config.json",')
        yield* fs.writeFileString(options.path, updated).pipe(Effect.catch(() => Effect.void))
      }
      return data
    })

    const loadFile = Effect.fnUntraced(function* (filepath: string, env?: Record<string, string>) {
      yield* Effect.logInfo("loading", { path: filepath })
      const text = yield* readConfigFile(filepath)
      if (!text) return {} as Info
      return yield* loadConfig(text, { path: filepath }, env)
    })

    const loadGlobal = Effect.fnUntraced(function* (env?: Record<string, string>) {
      let result: Info = {}
      // Seed the default global config with the schema for editor completion, but avoid writing when the user
      // explicitly routes config through env-provided paths or content.
      if (!Flag.OPENCODE_CONFIG && !Flag.OPENCODE_CONFIG_DIR && !Flag.OPENCODE_CONFIG_CONTENT) {
        const file = globalConfigFile()
        if (!existsSync(file)) {
          yield* fs
            .writeWithDirs(file, JSON.stringify({ $schema: "https://opencode.ai/config.json" }, null, 2))
            .pipe(Effect.catch(() => Effect.void))
        }
      }
      result = mergeConfig(result, yield* loadFile(path.join(Global.Path.config, "config.json"), env))
      result = mergeConfig(result, yield* loadFile(path.join(Global.Path.config, "opencode.json"), env))
      result = mergeConfig(result, yield* loadFile(path.join(Global.Path.config, "opencode.jsonc"), env))

      const legacy = path.join(Global.Path.config, "config")
      if (existsSync(legacy)) {
        yield* Effect.promise(() =>
          import(pathToFileURL(legacy).href, { with: { type: "toml" } })
            .then(async (mod) => {
              const { provider, model, ...rest } = mod.default
              if (provider && model) result.model = `${provider}/${model}`
              result["$schema"] = "https://opencode.ai/config.json"
              result = mergeConfig(result, rest)
              await fsNode.writeFile(path.join(Global.Path.config, "config.json"), JSON.stringify(result, null, 2))
              await fsNode.unlink(legacy)
            })
            .catch(() => {}),
        )
      }

      applyTimeZone(result.time?.timezone)
      return result
    })

    const [cachedGlobal, invalidateGlobal] = yield* Effect.cachedInvalidateWithTTL(
      loadGlobal().pipe(
        Effect.tapError((error) =>
          Effect.logError("failed to load global config, using defaults", { error: String(error) }),
        ),
        Effect.orElseSucceed((): Info => ({})),
      ),
      Duration.infinity,
    )

    const getGlobal = Effect.fn("Config.getGlobal")(function* () {
      return yield* cachedGlobal
    })

    const ensureGitignore = Effect.fn("Config.ensureGitignore")(function* (dir: string) {
      yield* fs.ensureDir(dir)
      const gitignore = path.join(dir, ".gitignore")
      const hasIgnore = yield* fs.existsSafe(gitignore)
      if (!hasIgnore) {
        yield* fs
          .writeFileString(
            gitignore,
            ["node_modules", "package.json", "package-lock.json", "bun.lock", ".gitignore"].join("\n"),
          )
          .pipe(
            Effect.catchIf(
              (e) => e.reason._tag === "PermissionDenied",
              () => Effect.void,
            ),
          )
      }
    })

    const loadInstanceState = Effect.fn("Config.loadInstanceState")(
      function* (ctx: InstanceContext) {
        const auth = yield* authSvc.all().pipe(Effect.orDie)

        let result: Info = {}
        const authEnv: Record<string, string> = {}
        const consoleManagedProviders = new Set<string>()
        let activeOrgName: string | undefined
        const commandLayers: State["commandLayers"] = []
        const agentLayers: State["agentLayers"] = []

        const pluginScopeForSource = Effect.fnUntraced(function* (source: string) {
          if (source.startsWith("http://") || source.startsWith("https://")) return "global"
          if (source === "OPENCODE_CONFIG_CONTENT") return "local"
          if (containsPath(source, ctx)) return "local"
          return "global"
        })

        const mergePluginOrigins = Effect.fnUntraced(function* (
          source: string,
          // mergePluginOrigins receives raw Specs from one config source, before provenance for this merge step
          // is attached.
          list: ConfigPluginV1.Spec[] | undefined,
          // Scope can be inferred from the source path, but some callers already know whether the config should
          // behave as global or local and can pass that explicitly.
          kind?: ConfigPlugin.Scope,
        ) {
          if (!list?.length) return
          const hit = kind ?? (yield* pluginScopeForSource(source))
          // Merge newly seen plugin origins with previously collected ones, then dedupe by plugin identity while
          // keeping the winning source/scope metadata for downstream installs, writes, and diagnostics.
          const plugins = ConfigPlugin.deduplicatePluginOrigins([
            ...(result.plugin_origins ?? []),
            ...list.map((spec) => ({ spec, source, scope: hit })),
          ])
          result.plugin = plugins.map((item) => item.spec)
          result.plugin_origins = plugins
        })

        const merge = (source: string, next: Info, kind?: ConfigPlugin.Scope, directory?: string) => {
          result = mergeConfigConcatArrays(result, next)
          if (next.command) commandLayers.push({ directory, value: next.command })
          if (next.agent) agentLayers.push({ directory, value: next.agent })
          return mergePluginOrigins(source, next.plugin, kind)
        }

        for (const [key, value] of Object.entries(auth)) {
          if (value.type === "wellknown") {
            const url = key.replace(/\/+$/, "")
            authEnv[value.key] = value.token
            const wellknownURL = `${url}/.well-known/opencode`
            const remoteConfig = yield* Effect.gen(function* () {
              yield* Effect.logDebug("fetching remote config", { url: wellknownURL })
              const wellknown = yield* fetchRemoteJson(wellknownURL, undefined, ConfigV1.WellKnown, url)
              const remote = yield* substituteWellKnownRemoteConfig({
                value: wellknown.remote_config,
                dir: url,
                source: wellknownURL,
                env: authEnv,
              })
              const fetchedConfig = remote
                ? yield* Effect.gen(function* () {
                    yield* Effect.logDebug("fetching remote config", { url: remote.url })
                    const data = yield* fetchRemoteJson(remote.url, remote.headers, Schema.Json, url)
                    if (isRecord(data) && isRecord(data.config)) return data.config
                    if (isRecord(data)) return data
                    return yield* Effect.die(
                      new Error(`failed to decode remote config from ${remote.url}: expected object`),
                    )
                  })
                : {}
              return mergeConfig(isRecord(wellknown.config) ? wellknown.config : {}, fetchedConfig)
            }).pipe(
              // An unreachable well-known endpoint skips that remote config instead of
              // failing the whole load. A login page still surfaces as a re-auth error.
              Effect.catchDefect((defect) =>
                RemoteAuthError.isInstance(defect)
                  ? Effect.die(defect)
                  : Effect.logWarning("failed to load wellknown config", { url, error: String(defect) }).pipe(
                      Effect.as(undefined),
                    ),
              ),
            )
            if (!remoteConfig) continue
            if (!remoteConfig.$schema) remoteConfig.$schema = "https://opencode.ai/config.json"
            const source = wellknownURL
            const next = yield* loadConfig(
              JSON.stringify(remoteConfig),
              {
                dir: path.dirname(source),
                source,
              },
              authEnv,
            )
            yield* merge(source, next, "global")
            yield* Effect.logDebug("loaded remote config from well-known", { url })
          }
        }

        const global = Object.keys(authEnv).length ? yield* loadGlobal(authEnv) : yield* getGlobal()
        yield* merge(Global.Path.config, global, "global")

        if (Flag.OPENCODE_CONFIG) {
          yield* merge(Flag.OPENCODE_CONFIG, yield* loadFile(Flag.OPENCODE_CONFIG, authEnv))
          yield* Effect.logDebug("loaded custom config", { path: Flag.OPENCODE_CONFIG })
        }

        if (!Flag.OPENCODE_DISABLE_PROJECT_CONFIG) {
          for (const file of yield* ConfigPaths.files("opencode", ctx.directory, ctx.worktree).pipe(Effect.orDie)) {
            yield* merge(file, yield* loadFile(file, authEnv), "local")
          }
        }

        result.agent = result.agent || {}
        result.mode = result.mode || {}
        result.plugin = result.plugin || []
        const directories = yield* ConfigPaths.directories(ctx.directory, ctx.worktree)

        if (Flag.OPENCODE_CONFIG_DIR) {
          yield* Effect.logDebug("loading config from OPENCODE_CONFIG_DIR", { path: Flag.OPENCODE_CONFIG_DIR })
        }

        const deps: Fiber.Fiber<void>[] = []

        for (const dir of directories) {
          if (dir.endsWith(".opencode") || dir === Flag.OPENCODE_CONFIG_DIR) {
            for (const file of ["opencode.json", "opencode.jsonc"]) {
              const source = path.join(dir, file)
              yield* Effect.logDebug(`loading config from ${source}`)
              yield* merge(source, yield* loadFile(source, authEnv), undefined, dir)
              result.agent ??= {}
              result.mode ??= {}
              result.plugin ??= []
            }
          }

          yield* ensureGitignore(dir).pipe(Effect.orDie)

          if (!Flag.OPENCODE_DISABLE_CONFIG_INSTALL) {
            const dep = yield* npmSvc
              .install(dir, {
                add: [
                  {
                    name: "@opencode-ai/plugin",
                    version: InstallationLocal ? undefined : InstallationVersion,
                  },
                ],
              })
              .pipe(
                Effect.exit,
                Effect.tap((exit) =>
                  Exit.isFailure(exit)
                    ? Effect.logWarning("background dependency install failed", { dir, error: String(exit.cause) })
                    : Effect.void,
                ),
                Effect.asVoid,
                Effect.forkDetach,
              )
            deps.push(dep)
          }

          const loaded = yield* Effect.promise(() => ConfigCommand.load(dir))
          for (const diag of loaded.diagnostics) {
            yield* Effect.logWarning("invalid command file", { path: diag.path, message: diag.message })
          }
          result.command = mergeDeep(result.command ?? {}, loaded.commands)
          commandLayers.push({ directory: dir, value: dir })
          const scanned = yield* Effect.promise(() => ConfigAgent.scan(dir))
          for (const diag of scanned.diagnostics) {
            yield* Effect.logWarning("invalid agent file", {
              path: diag.path,
              message: diag.message,
              issues: diag.issues,
            })
          }
          result.agent = mergeDeep(result.agent ?? {}, scanned.agents)
          result.agent = mergeDeep(result.agent ?? {}, yield* Effect.promise(() => ConfigAgent.loadMode(dir)))
          agentLayers.push({ directory: dir, value: dir })
          // Auto-discovered plugins under `.opencode/plugin(s)` are already local files, so ConfigPlugin.load
          // returns normalized Specs and we only need to attach origin metadata here.
          const list = yield* Effect.promise(() => ConfigPlugin.load(dir))
          yield* mergePluginOrigins(dir, list)
        }

        if (process.env.OPENCODE_CONFIG_CONTENT) {
          const source = "OPENCODE_CONFIG_CONTENT"
          const next = yield* loadConfig(process.env.OPENCODE_CONFIG_CONTENT, {
            dir: ctx.directory,
            source,
          })
          yield* merge(source, next, "local")
          yield* Effect.logDebug("loaded custom config from OPENCODE_CONFIG_CONTENT")
        }

        const activeAccount = Option.getOrUndefined(
          yield* accountSvc.active().pipe(Effect.catch(() => Effect.succeed(Option.none()))),
        )
        if (activeAccount?.active_org_id) {
          const accountID = activeAccount.id
          const orgID = activeAccount.active_org_id
          const url = activeAccount.url
          yield* Effect.gen(function* () {
            const [configOpt, tokenOpt] = yield* Effect.all(
              [accountSvc.config(accountID, orgID), accountSvc.token(accountID)],
              { concurrency: 2 },
            )
            if (Option.isSome(tokenOpt)) {
              process.env["OPENCODE_CONSOLE_TOKEN"] = tokenOpt.value
              yield* env.set("OPENCODE_CONSOLE_TOKEN", tokenOpt.value)
            }

            if (Option.isSome(configOpt)) {
              const source = `${url}/api/config`
              const next = yield* loadConfig(JSON.stringify(configOpt.value), {
                dir: path.dirname(source),
                source,
              })
              for (const providerID of Object.keys(next.provider ?? {})) {
                consoleManagedProviders.add(providerID)
              }
              yield* merge(source, next, "global")
            }
          }).pipe(
            Effect.withSpan("Config.loadActiveOrgConfig"),
            Effect.catch((err) =>
              Effect.logDebug("failed to fetch remote account config", {
                error: err instanceof Error ? err.message : String(err),
              }),
            ),
          )
        }

        const managedDir = ConfigManaged.managedConfigDir()
        if (existsSync(managedDir)) {
          for (const file of ["opencode.json", "opencode.jsonc"]) {
            const source = path.join(managedDir, file)
            yield* merge(source, yield* loadFile(source), "global")
          }
        }

        // macOS managed preferences (.mobileconfig deployed via MDM) override everything
        const managed = yield* Effect.promise(() => ConfigManaged.readManagedPreferences())
        if (managed) {
          const next = yield* loadConfig(managed.text, {
            dir: path.dirname(managed.source),
            source: managed.source,
          })
          result = mergeConfigConcatArrays(result, next)
          if (next.command) commandLayers.push({ value: next.command })
          if (next.agent) agentLayers.push({ value: next.agent })
        }

        const legacyPluginSources = (result.plugin_origins ?? [])
          .filter((origin) => isFoldedPlugin(origin.spec))
          .map((origin) => origin.source)
        const activePlugins = result.plugin?.filter((spec) => !isFoldedPlugin(spec)) ?? []
        if (activePlugins.length !== (result.plugin?.length ?? 0)) {
          result.plugin = activePlugins
          result.plugin_origins = result.plugin_origins?.filter((origin) => !isFoldedPlugin(origin.spec))
          const files = new Set([
            ...legacyPluginSources,
            ...["config.json", "opencode.json", "opencode.jsonc"].map((file) => path.join(Global.Path.config, file)),
          ])
          yield* Effect.promise(() =>
            Promise.all([...files].filter((file) => existsSync(file)).map(migrateFoldedPlugins)),
          )
        }

        for (const [name, mode] of Object.entries(result.mode ?? {})) {
          result.agent = mergeDeep(result.agent ?? {}, {
            [name]: {
              ...mode,
              mode: "primary" as const,
            },
          })
        }

        if (Flag.OPENCODE_PERMISSION) {
          try {
            result.permission = mergeDeep(result.permission ?? {}, JSON.parse(Flag.OPENCODE_PERMISSION))
          } catch (err) {
            yield* Effect.logWarning("OPENCODE_PERMISSION contains invalid JSON, skipping", { err })
          }
        }

        if (result.tools) {
          const perms: Record<string, ConfigPermissionV1.Action> = {}
          for (const [tool, enabled] of Object.entries(result.tools)) {
            const action: ConfigPermissionV1.Action = enabled ? "allow" : "deny"
            if (tool === "write" || tool === "edit" || tool === "patch") {
              perms.edit = action
              continue
            }
            perms[tool] = action
          }
          result.permission = mergeDeep(perms, result.permission ?? {})
        }

        if (!result.username) {
          try {
            result.username = os.userInfo().username || "user"
          } catch (err) {
            yield* Effect.logWarning("failed to read system username, using fallback", { err })
            result.username = "user"
          }
        }

        if (result.autoshare === true && !result.share) {
          result.share = "auto"
        }

        if (Flag.OPENCODE_DISABLE_AUTOCOMPACT) {
          result.compaction = { ...result.compaction, auto: false }
        }
        if (Flag.OPENCODE_DISABLE_PRUNE) {
          result.compaction = { ...result.compaction, prune: false }
        }

        return {
          config: result,
          directories,
          commandLayers,
          agentLayers,
          agentSnapshot: structuredClone(result.agent ?? {}),
          deps,
          consoleState: {
            consoleManagedProviders: Array.from(consoleManagedProviders),
            activeOrgName,
            switchableOrgCount: 0,
          },
        }
      },
      Effect.provideService(FSUtil.Service, fs),
    )

    const state = yield* InstanceState.make<State>(
      Effect.fn("Config.state")(function* (ctx) {
        return yield* loadInstanceState(ctx).pipe(Effect.orDie, Effect.annotateLogs({ channel: "config" }))
      }),
    )

    const get = Effect.fn("Config.get")(function* () {
      return yield* InstanceState.use(state, (s) => s.config)
    })

    const directories = Effect.fn("Config.directories")(function* () {
      const ctx = yield* InstanceState.context
      return yield* ConfigPaths.directories(ctx.directory, ctx.worktree).pipe(
        Effect.provideService(FSUtil.Service, fs),
        Effect.orDie,
      )
    })

    // Rebuilds commands with the startup merge order, rescanning command dirs so file edits apply live.
    const commands = Effect.fn("Config.commands")(function* () {
      const s = yield* InstanceState.get(state)
      const layers = liveMarkdownLayers(s.commandLayers, s.directories, yield* directories())
      const loaded = yield* Effect.promise(() =>
        Promise.all(
          layers.map((layer) =>
            typeof layer === "string" ? ConfigCommand.load(layer) : { commands: layer, diagnostics: [] },
          ),
        ),
      )
      return {
        commands: loaded.reduce<NonNullable<Info["command"]>>((acc, layer) => mergeDeep(acc, layer.commands), {}),
        diagnostics: loaded.flatMap((layer) => layer.diagnostics),
      }
    })

    // Rebuilds agents with the startup merge order, rescanning agent dirs so markdown edits apply live.
    // Reapply only plugin changes, so untouched fields still follow markdown edits and removals.
    const agents = Effect.fn("Config.agents")(function* () {
      const s = yield* InstanceState.get(state)
      const layers = liveMarkdownLayers(s.agentLayers, s.directories, yield* directories())
      const loaded = yield* Effect.promise(() =>
        Promise.all(
          layers.map(async (layer) => {
            if (typeof layer !== "string") return { agents: layer, diagnostics: [] }
            const scanned = await ConfigAgent.scan(layer)
            return {
              agents: mergeDeep(scanned.agents, await ConfigAgent.loadMode(layer)),
              diagnostics: scanned.diagnostics,
            }
          }),
        ),
      )
      const fromLayers = loaded.reduce<NonNullable<Info["agent"]>>((acc, layer) => mergeDeep(acc, layer.agents), {})
      const modes = Object.fromEntries(
        Object.entries(s.config.mode ?? {}).map(([name, mode]) => [name, { ...mode, mode: "primary" as const }]),
      )
      return {
        agents: applyAgentOverrides(mergeDeep(fromLayers, modes), s.agentSnapshot, s.config.agent ?? {}),
        diagnostics: loaded.flatMap((layer) => layer.diagnostics),
      }
    })

    const getConsoleState = Effect.fn("Config.getConsoleState")(function* () {
      return yield* InstanceState.use(state, (s) => s.consoleState)
    })

    const waitForDependencies = Effect.fn("Config.waitForDependencies")(function* () {
      yield* InstanceState.useEffect(state, (s) =>
        Effect.forEach(s.deps, Fiber.join, { concurrency: "unbounded" }).pipe(Effect.asVoid),
      )
    })

    const update = Effect.fn("Config.update")(function* (config: Info) {
      const dir = yield* InstanceState.directory
      const file = path.join(dir, "config.json")
      const existing = yield* loadFile(file)
      const text = yield* readConfigFile(file)
      const original = text ? ConfigParse.jsonc(text, file) : writable(existing)
      yield* fs
        .writeFileString(
          file,
          JSON.stringify(mergeDeep(isRecord(original) ? original : writable(existing), writable(config)), null, 2),
        )
        .pipe(Effect.orDie)
    })

    const invalidate = Effect.fn("Config.invalidate")(function* () {
      yield* invalidateGlobal
    })

    // Parses the local JSON config files a reload would load, failing with the loaders' ConfigJsonError or
    // ConfigInvalidError before anything is disposed. Skips caching, writes, npm installs, and plugin/agent scans.
    // Remote, account, and managed sources are not checked here.
    const preflight = Effect.fn("Config.preflight")(
      function* (ctx: InstanceContext) {
        const directories = yield* ConfigPaths.directories(ctx.directory, ctx.worktree).pipe(Effect.orDie)
        const projectFiles = yield* ConfigPaths.files("opencode", ctx.directory, ctx.worktree).pipe(Effect.orDie)
        const dirFiles = directories.flatMap((dir) =>
          dir.endsWith(".opencode") || dir === Flag.OPENCODE_CONFIG_DIR
            ? ["opencode.json", "opencode.jsonc"].map((file) => path.join(dir, file))
            : [],
        )
        const files = [
          ...["config.json", "opencode.json", "opencode.jsonc"].map((file) => path.join(Global.Path.config, file)),
          ...(Flag.OPENCODE_CONFIG ? [Flag.OPENCODE_CONFIG] : []),
          ...projectFiles,
          ...dirFiles,
        ]
        yield* Effect.forEach(
          files,
          (filepath) =>
            Effect.gen(function* () {
              const text = yield* readConfigFile(filepath)
              if (!text) return
              const expanded = yield* ConfigVariable.substitute({ text, type: "path", path: filepath })
              yield* decodeConfig(ConfigParse.jsonc(expanded, filepath), filepath)
            }),
          { discard: true },
        )
      },
      Effect.provideService(FSUtil.Service, fs),
    )

    const updateGlobal = Effect.fn("Config.updateGlobal")(function* (config: Info) {
      const file = globalConfigFile()
      const before = (yield* readConfigFile(file)) ?? "{}"
      const patch = writableGlobal(config)

      let next: Info
      let changed: boolean
      if (!file.endsWith(".jsonc")) {
        const existing = ConfigParse.jsonc(before, file)
        ConfigParse.schema(InfoSchema, ConfigV2Compat.lower(normalizeLoadedConfig(existing), file).value, file)
        const merged = mergeDeep(isRecord(existing) ? existing : {}, patch)
        const serialized = JSON.stringify(merged, null, 2)
        next = yield* decodeConfig(merged, file)
        changed = serialized !== before
        if (changed) yield* fs.writeFileString(file, serialized).pipe(Effect.orDie)
      } else {
        const updated = patchJsonc(before, patch)
        next = yield* decodeConfig(ConfigParse.jsonc(updated, file), file)
        changed = updated !== before
        if (changed) yield* fs.writeFileString(file, updated).pipe(Effect.orDie)
      }

      if (changed) {
        yield* invalidate()
        if (isCompactionUpdate(config)) yield* ScopedCache.invalidateAll(state.cache)
      }
      return { info: next, changed }
    })

    return Service.of({
      get,
      getGlobal,
      getConsoleState,
      update,
      updateGlobal,
      invalidate,
      preflight,
      directories,
      waitForDependencies,
      commands,
      agents,
    })
  }),
)

export const node = LayerNode.make({
  service: Service,
  layer: layer,
  deps: [FSUtil.node, Auth.node, Account.node, Env.node, Npm.node, httpClient],
})

export * as Config from "./config"

function liveMarkdownLayers<T>(layers: MarkdownLayer<T>[], boot: string[], live: string[]) {
  const result = [...layers]
  for (const [index, directory] of live.entries()) {
    if (boot.includes(directory)) continue
    const next = live.slice(index + 1).find((dir) => boot.includes(dir))
    const position = next
      ? result.findIndex((layer) => layer.directory === next)
      : result.findLastIndex((layer) => layer.directory !== undefined) + 1
    result.splice(position, 0, { directory, value: directory })
  }
  return result.map((layer) => layer.value)
}

function applyAgentOverrides<T extends Record<string, unknown>>(
  fresh: T,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): T {
  const result = { ...fresh }
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (Object.hasOwn(before, key) === Object.hasOwn(after, key) && isDeepStrictEqual(before[key], after[key])) continue
    if (!Object.hasOwn(after, key)) {
      delete result[key]
      continue
    }
    Object.assign(result, {
      [key]:
        isRecord(before[key]) && isRecord(after[key])
          ? applyAgentOverrides(isRecord(result[key]) ? result[key] : {}, before[key], after[key])
          : after[key],
    })
  }
  return result
}
