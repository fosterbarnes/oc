import { readdir, rm } from "node:fs/promises"
import path from "path"
import { Effect } from "effect"
import { Global } from "@opencode-ai/core/global"

// Upstream's plugin `ctx.storage`: one JSON file per key (`models`, `sessions/<id>`, `forks/<id>`,
// `sessions/<id>:<config dir>`). Characters a file name cannot hold are written as `%xx`, so plain keys keep their files.
const root = () => path.join(Global.Path.data, "claude-agent")
const encode = (segment: string) =>
  encodeURIComponent(segment).replace(/[!'()*~]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
const filePath = (key: string) => path.join(root(), ...key.split("/").map(encode)) + ".json"
const file = (key: string) => Bun.file(filePath(key))

export const remove = (key: string) => Effect.promise(() => rm(filePath(key), { force: true }))

// Keys under the prefix's folder whose name starts with the rest of the prefix.
export const scan = (options: { readonly prefix: string }) =>
  Effect.promise(async () => {
    const parts = options.prefix.split("/")
    const start = parts.pop() ?? ""
    const names = await readdir(path.join(root(), ...parts.map(encode))).catch(() => [] as string[])
    const entries = names
      .filter((name) => name.endsWith(".json"))
      .map((name) => decodeURIComponent(name.slice(0, -".json".length)))
      .filter((name) => name.startsWith(start))
      .map((name) => ({ key: [...parts, name].join("/") }))
    return { entries }
  })

export const get = (key: string) =>
  Effect.promise(() =>
    file(key)
      .json()
      .catch((): unknown => undefined),
  )

export const set = (key: string, value: unknown) =>
  Effect.promise(() => Bun.write(file(key), JSON.stringify(value))).pipe(Effect.asVoid)

// oc sessions keep no fork lineage (upstream's `session.fork`), so it lives here. Only forks of a session Claude
// has a transcript for are recorded.
export const recordFork = Effect.fnUntraced(function* (sessionID: string, sourceID: string) {
  if ((yield* get(`sessions/${sourceID}`)) === undefined) return
  yield* set(`forks/${sessionID}`, sourceID)
})

export const forkSource = (sessionID: string) =>
  get(`forks/${sessionID}`).pipe(Effect.map((value) => (typeof value === "string" ? value : undefined)))

export * as ClaudeAgentStorage from "./storage"
