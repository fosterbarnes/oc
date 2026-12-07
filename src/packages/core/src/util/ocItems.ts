// Config items: skills, commands, agents, themes, prompts, instructions, code, and settings keys,
// collected as portable units with ids that match across machines. Export/import (`ocPack.ts`) and
// tailnet sync (`ocSync.ts`) share this model. The wire form (`toWire`) is the same on every
// machine: home folder replaced by HOME_TOKEN, secrets redacted. Plan: docs/dev/syncPlan.md.
import { existsSync, type Stats } from "node:fs"
import fs from "node:fs/promises"
import path from "node:path"
import { applyEdits, modify, parse, type ParseError } from "jsonc-parser"
import { Global } from "../global"
import { Flock } from "./flock"
import { Hash } from "./hash"

export const REDACTED = "<redacted>"
export const HOME_TOKEN = "{{OC_HOME}}"

export type Root = "config" | "legacy"
export type Category =
  | "skill"
  | "command"
  | "agent"
  | "theme"
  | "prompt"
  | "instruction"
  | "code"
  | "config"
  | "tui"
  | "oc"
export type KeyFile = "opencode" | "tui" | "oc"
export type Source = Root | KeyFile
export type Tag = "windows" | "posix" | "localMcp"
export type FileEntry = { path: string; text?: string; base64?: string }
type ItemBase = { id: string; category: Category; label: string; code: boolean }
export type FilesItem = ItemBase & { kind: "files"; root: Root; files: FileEntry[] }
export type KeyItem = ItemBase & { kind: "key"; file: KeyFile; path: string[]; value: unknown }
export type Item = FilesItem | KeyItem
export type Entry = { item: Item; status: "new" | "changed"; missing: string[] }
// One row of the picker tree. `key` is an id prefix (ends in `:` `/` `.`), a full item id, or `tag:<Tag>`.
export type TreeNode = { key: string; title: string; depth: number; ids: string[]; parent?: string; leaf: boolean }

export const CATEGORY_TITLE: Record<Category, string> = {
  skill: "Skills",
  command: "Commands",
  agent: "Agents",
  theme: "Themes",
  prompt: "Prompts",
  instruction: "Instructions",
  config: "Config (opencode.jsonc)",
  tui: "TUI settings (tui.json)",
  oc: "oc settings (oc.json)",
  code: "Code: tools, plugins, scripts",
}
export const TAG_TITLE: Record<Tag, string> = {
  windows: "Windows-only",
  posix: "Mac/Linux-only",
  localMcp: "Local MCP servers",
}

const _MAX_FILE = 2 * 1024 * 1024
const _KEEP_BACKUPS = 10
const _ROOTS = new Set<string>(["config", "legacy"])
const _KEY_FILES = new Set<string>(["opencode", "tui", "oc"])
// Folder (relative to a root) -> category; each file is one item, except skills (one item per SKILL.md folder).
const _FILE_DIRS: [string, Category][] = [
  ["command", "command"],
  ["commands", "command"],
  ["agent", "agent"],
  ["agents", "agent"],
  ["themes", "theme"],
  ["prompts", "prompt"],
  ["tool", "code"],
  ["tools", "code"],
  ["plugin", "code"],
  ["plugins", "code"],
  ["scripts", "code"],
]
// opencode.jsonc maps split one level down so one agent or MCP server can be picked alone.
const _SPLIT_KEYS = new Set(["agent", "command", "mcp", "provider"])
// oc.json keys that describe this machine, not a preference. `sync` is per machine too.
// `claudeAccountNames` is keyed by this machine's Claude config folders: the server derives it from the
// synced, email-keyed `claudeAccounts` (provider/claude-code/warmup/synced.ts).
const _MACHINE_OC_KEYS = new Set([
  "executable",
  "ocDir",
  "homeDir",
  "server",
  "revive",
  "allowImport",
  "sync",
  "claudeAccountNames",
  // /mirror: ssh destinations and accept/revive choices are per machine; a synced ssh value
  // would reach every peer's ssh command line (core util/ocMirror.ts).
  "mirror",
])

// `local/` in a config root holds this machine's own files, such as the machine rules that every harness's
// AGENTS.md imports. `collect` never reads it (not in `_FILE_DIRS`), and `assertSafe` refuses any item
// that would write into it, so neither sync nor an imported pack can carry one machine's files to another.
const _LOCAL_DIR = "local"

// Every read-modify-write of oc.json (server settings writes and sync applies) holds this lock.
export const OC_CONFIG_LOCK = "oc-config"
// Every write of tui.json (TUI settings writes and sync applies) holds this lock. A caller that needs
// both takes OC_CONFIG_LOCK first.
export const TUI_CONFIG_LOCK = "tui-config"

/** True for an `oc:<key>` item id whose key never leaves this machine. */
export function machineOnly(id: string) {
  return id.startsWith("oc:") && _MACHINE_OC_KEYS.has(id.slice(3).split(".")[0]!)
}
// `.tmp-<pid>`: a write `apply` did not finish. `.bak`, `.bak-<stamp>`, `.orig`, `~`: backup copies.
const _SKIP_NAME =
  /^(node_modules|\.git|\.DS_Store|auth\.json|\.env.*|.*\.(pem|key)|.*\.tmp-\d+|.*\.bak(-.*)?|.*\.orig|.*~)$/i
const _SECRET_KEY = /api[-_]?key|token|secret|password|authorization/i
const _SCRIPT_FILE = /\.(ps1|sh|bash|zsh|py|js|mjs|cjs|ts|exe|bat|cmd)$/i
const _WINDOWS_FILE = /\.(ps1|psm1|bat|cmd|exe)$/i
const _POSIX_FILE = /\.(sh|bash|zsh)$/i
const _WINDOWS_PATH = /\b[a-z]:[\\/]|\.(exe|ps1|cmd|bat)\b/i
// Held entries: links, shortcuts, and cloud placeholders are never read, followed, synced, or exported.
const _SHORTCUT = /\.(lnk|pif|url|website|appref-ms|library-ms|scf|webloc|inetloc|fileloc|desktop)$/i
const _ICLOUD_STUB = /^\..+\.icloud$/
// A Finder alias (often no extension) starts with this bookmark header.
const _ALIAS = Buffer.from("book\0\0\0\0mark", "latin1")
// Windows file attributes: REPARSE_POINT, and OFFLINE | RECALL_ON_OPEN | RECALL_ON_DATA_ACCESS
// (OneDrive and other cloud placeholders). GetFileAttributesW reads them without a download.
const _REPARSE = 0x400
const _PLACEHOLDER = 0x1000 | 0x40000 | 0x400000
const _NO_ATTRIBUTES = 0xffffffff
// macOS st_flags SF_DATALESS: an iCloud or File Provider file whose data is not on disk.
const _SF_DATALESS = 0x40000000
const _FILE_CATEGORIES: Category[] = ["skill", "instruction", ...new Set(_FILE_DIRS.map((entry) => entry[1]))]

export function rootDir(root: Root) {
  return root === "config" ? Global.Path.config : path.join(Global.Path.home, ".opencode")
}

// --- Collect ---

// File reads keyed by absolute path; a rescan reads only files whose mtime or size changed. `scan` is the
// last collect that used the entry; each collect drops the ones it did not use (deleted or renamed files).
const _cache = new Map<string, { mtimeMs: number; size: number; data: Buffer; scan: number }>()
let _scan = 0

// `unread`: sources that could not be read this time (missing root, broken jsonc). Sync must not
// treat their items as deleted. `partial`: `category:root` id prefixes where a folder or entry could
// not be read (permissions, dangling link), so items under them may be missing without being
// deleted. `held`: item ids (or prefixes, see `isHeld`) behind a link, shortcut, or cloud placeholder,
// with the reason: never collected, and sync keeps their state without a tombstone. `mtimes`: newest
// file time per item id.
export async function collect() {
  const skipped: string[] = []
  const unread = new Set<Source>()
  const partial = new Set<string>()
  const held = new Map<string, string>()
  const scan = ++_scan
  const found = [
    ...(await collectRoot("config", skipped, unread, partial, held)),
    ...(await collectRoot("legacy", skipped, unread, partial, held)),
    ...(await collectKeys(unread, held)),
  ]
  for (const [file, entry] of _cache) if (entry.scan < scan) _cache.delete(file)
  return {
    items: found.map((entry) => entry.item),
    mtimes: new Map(found.map((entry) => [entry.item.id, entry.mtime])),
    skipped,
    unread,
    partial,
    held,
  }
}

// A held key covers its exact id, ids below it (`/`), and, when it ends in `:`, every id it prefixes.
export function isHeld(id: string, held: ReadonlyMap<string, string>) {
  return [...held.keys()].some(
    (key) => id === key || id.startsWith(`${key}/`) || (key.endsWith(":") && id.startsWith(key)),
  )
}

type Found = { item: Item; mtime: number }
type Unreadable = (rel: string, error: NodeJS.ErrnoException) => void
// `hold`: maps a held entry (path relative to the root) to the item id it keeps out.
type Report = { unreadable: Unreadable; hold: (rel: string, reason: string) => void }

// Paths already reported as unreadable, so a 20 s sync loop logs each once.
const _warned = new Set<string>()
// readdir codes that mean the folder is not there: it holds no items, so deleting `commands/` syncs.
const _GONE = new Set(["ENOENT", "ENOTDIR"])

async function collectRoot(
  root: Root,
  skipped: string[],
  unread: Set<Source>,
  partial: Set<string>,
  held: Map<string, string>,
): Promise<Found[]> {
  const base = rootDir(root)
  const rootHeld = await heldPath(base)
  if (rootHeld) {
    for (const category of _FILE_CATEGORIES) held.set(`${category}:${root}:`, rootHeld)
    return []
  }
  const names = await fs.readdir(base).catch(() => undefined)
  if (!names) {
    unread.add(root)
    return []
  }
  const report = (category: Category, id = (rel: string) => filesId(category, root, rel)): Report => ({
    unreadable: (rel, error) => {
      partial.add(`${category}:${root}`)
      const file = path.join(base, rel)
      if (_warned.has(file)) return
      _warned.add(file)
      console.warn(
        `oc items: cannot read ${file} (${error.code ?? error.message}); keeping its ${category} items as they were`,
      )
    },
    hold: (rel, reason) => held.set(id(rel), reason),
  })
  // `skills` itself maps to `skill:<root>:`, a prefix over every skill.
  const skills = await collectSkills(
    root,
    base,
    "skills",
    skipped,
    report("skill", (rel) => filesId("skill", root, rel.slice("skills/".length))),
  )
  const files = await Promise.all(
    _FILE_DIRS.map(async ([dir, category]) => {
      const paths = await walk(base, dir, skipped, report(category))
      return Promise.all(
        paths
          .filter((file) => category !== "theme" || file.endsWith(".json"))
          .filter((file) => !["command", "agent"].includes(category) || file.endsWith(".md"))
          .map((file) => filesItem(root, base, category, file, [file], category === "code", report(category))),
      )
    }),
  )
  const instructions = await Promise.all(
    names
      .filter((name) => name.endsWith(".md"))
      .map(async (name) =>
        (await classify(base, name, report("instruction")))?.isFile()
          ? filesItem(root, base, "instruction", name, [name], false, report("instruction"))
          : undefined,
      ),
  )
  return [...skills, ...[...files.flat(), ...instructions].filter((item): item is Found => item !== undefined)]
}

// One item per folder holding SKILL.md, with every file under it. Any held file holds the whole skill.
async function collectSkills(
  root: Root,
  base: string,
  dir: string,
  skipped: string[],
  report: Report,
): Promise<Found[]> {
  if (dir === "skills" && !(await classify(base, dir, report))?.isDirectory()) return []
  const names = await listNames(base, dir, report.unreadable)
  if (names.includes("SKILL.md") || names.includes(".SKILL.md.icloud")) {
    const holds: string[] = []
    const skill: Report = {
      unreadable: report.unreadable,
      hold: (rel, reason) => {
        holds.push(rel)
        report.hold(dir, reason)
      },
    }
    const files = await walk(base, dir, skipped, skill)
    if (holds.length) return []
    const item = await filesItem(
      root,
      base,
      "skill",
      dir.slice("skills/".length),
      files,
      files.some((f) => _SCRIPT_FILE.test(f)),
      skill,
    )
    return item ? [item] : []
  }
  const children = await Promise.all(
    names
      .filter((name) => !_SKIP_NAME.test(name))
      .map(async (name) => {
        const stat = await classify(base, `${dir}/${name}`, report)
        return stat?.isDirectory() ? collectSkills(root, base, `${dir}/${name}`, skipped, report) : []
      }),
  )
  return children.flat()
}

// Every plain file under `base/dir`, as forward-slash paths relative to `base`. Held entries are
// reported, never followed.
async function walk(base: string, dir: string, skipped: string[], report: Report, depth = 0): Promise<string[]> {
  if (depth > 8) return []
  if (depth === 0 && !(await classify(base, dir, report))?.isDirectory()) return []
  const names = await listNames(base, dir, report.unreadable)
  const nested = await Promise.all(
    names
      .filter((name) => !_SKIP_NAME.test(name))
      .map(async (name) => {
        const rel = `${dir}/${name}`
        const stat = await classify(base, rel, report)
        if (stat?.isDirectory()) return walk(base, rel, skipped, report, depth + 1)
        if (!stat?.isFile()) return []
        if (stat.size > _MAX_FILE) {
          skipped.push(rel)
          return []
        }
        return [rel]
      }),
  )
  return nested.flat()
}

// A folder that exists but cannot be listed is unreadable; a missing one holds no items.
function listNames(base: string, dir: string, unreadable: Unreadable) {
  return fs.readdir(path.join(base, dir)).catch((error: NodeJS.ErrnoException) => {
    if (!_GONE.has(error.code ?? "")) unreadable(dir, error)
    return [] as string[]
  })
}

// The entry's own lstat when it is a plain local file or folder, checked before anything reads or
// lists it. A held entry is reported; a missing one is a deletion; any other error is unreadable.
async function classify(base: string, rel: string, report: Report): Promise<Stats | undefined> {
  const full = path.join(base, rel)
  const stat = await fs.lstat(full).catch((error: NodeJS.ErrnoException) => {
    if (!_GONE.has(error.code ?? "")) report.unreadable(rel, error)
    return undefined
  })
  if (!stat) return undefined
  const reason = heldReason(full, stat)
  if (!reason) return stat
  // An iCloud stub `.name.icloud` stands for `name`: hold that item, or sync would tombstone it.
  report.hold(rel.replace(/(^|\/)\.([^/]+)\.icloud$/, "$1$2"), reason)
  return undefined
}

// The reason for the first held folder from the home folder down to `full` (all of `full` when it
// is outside home). A missing segment is not held: the caller sees it as missing.
async function heldPath(full: string) {
  const home = Global.Path.home
  const parts = inside(home, full) ? path.relative(home, full).split(path.sep) : []
  const chain = parts.length ? parts.map((_, index) => path.join(home, ...parts.slice(0, index + 1))) : [full]
  for (const entry of chain) {
    const stat = await fs.lstat(entry).catch(() => undefined)
    if (!stat) return undefined
    const reason = heldReason(entry, stat)
    if (reason) return reason
  }
  return undefined
}

// Why sync and export must not read an entry, or undefined for a plain local file or folder. Reads
// metadata only, so a cloud placeholder is never downloaded.
function heldReason(full: string, stat: Stats) {
  if (stat.isSymbolicLink()) return "link"
  if (!stat.isFile() && !stat.isDirectory()) return "not a file or folder"
  const attributes = windowsAttributes(full)
  if (attributes === _NO_ATTRIBUTES) return "attributes unreadable"
  if (attributes & _REPARSE) return "link"
  if (attributes & _PLACEHOLDER) return "cloud placeholder"
  if (stat.isDirectory()) return undefined
  const name = path.basename(full)
  if (_SHORTCUT.test(name)) return "shortcut"
  if (_ICLOUD_STUB.test(name) || (stat.blocks === 0 && stat.size > 0 && dataless(full))) return "cloud placeholder"
  return undefined
}

// `bun:ffi` is required on first use, not imported, so Node bundles can load this module.
const openKernel32 = () => {
  const ffi: typeof import("bun:ffi") = require("bun:ffi")
  return {
    ptr: ffi.ptr,
    ...ffi.dlopen("kernel32.dll", {
      GetFileAttributesW: { args: [ffi.FFIType.ptr], returns: ffi.FFIType.u32 },
    }).symbols,
  }
}
let _kernel32: ReturnType<typeof openKernel32> | undefined

// 0 off Windows. `\\?\` lifts the 260-character limit on drive paths.
function windowsAttributes(full: string) {
  if (process.platform !== "win32") return 0
  const resolved = path.resolve(full)
  const wide = Buffer.from(`${/^[a-z]:\\/i.test(resolved) ? "\\\\?\\" : ""}${resolved}\0`, "utf16le")
  const kernel32 = (_kernel32 ??= openKernel32())
  return kernel32.GetFileAttributesW(kernel32.ptr(wide))
}

// macOS only: a file with no blocks but a size may be dataless. `stat -f %Xf` prints st_flags
// without opening the file; a failed check holds the file.
function dataless(full: string) {
  if (process.platform !== "darwin") return false
  const result = Bun.spawnSync(["/usr/bin/stat", "-f", "%Xf", full], { stdout: "pipe", stderr: "ignore" })
  if (result.exitCode !== 0) return true
  return (Number.parseInt(result.stdout.toString().trim(), 16) & _SF_DATALESS) !== 0
}

async function filesItem(
  root: Root,
  base: string,
  category: Category,
  label: string,
  paths: string[],
  code: boolean,
  report: Report,
): Promise<Found | undefined> {
  const read = await Promise.all(
    paths.map((rel) =>
      readCached(path.join(base, rel)).catch((error: NodeJS.ErrnoException) => {
        report.unreadable(rel, error)
        return undefined
      }),
    ),
  )
  // A file deleted or locked since the walk: skip the whole item this scan (`partial` keeps its
  // state), because an item missing one file would sync as an edit that removes it.
  const complete = read.filter((entry) => entry !== undefined)
  if (complete.length !== paths.length) return undefined
  const alias = paths.find((_, index) => complete[index].data.subarray(0, _ALIAS.length).equals(_ALIAS))
  if (alias) {
    report.hold(alias, "Finder alias")
    return undefined
  }
  const files = paths.map((rel, index) => {
    const data = complete[index].data
    return data.includes(0)
      ? { path: rel, base64: data.toString("base64") }
      : { path: rel, text: data.toString("utf8") }
  })
  const display = category === "skill" ? label : label.replace(/^[^/]+\//, "")
  return {
    item: { kind: "files", id: filesId(category, root, label), category, label: display, code, root, files },
    mtime: Math.max(0, ...complete.map((entry) => entry.mtimeMs)),
  }
}

async function readCached(file: string) {
  const stat = await fs.stat(file)
  const hit = _cache.get(file)
  if (hit && hit.mtimeMs === stat.mtimeMs && hit.size === stat.size) {
    hit.scan = _scan
    return hit
  }
  const entry = { mtimeMs: stat.mtimeMs, size: stat.size, data: await fs.readFile(file), scan: _scan }
  _cache.set(file, entry)
  return entry
}

async function collectKeys(unread: Set<Source>, held: Map<string, string>): Promise<Found[]> {
  const files = await Promise.all((["opencode", "tui", "oc"] as const).map((file) => readKeyFile(file, held)))
  return files.flatMap((read, index) => {
    const file = (["opencode", "tui", "oc"] as const)[index]
    if (!read) {
      unread.add(file)
      return []
    }
    const found = (item: KeyItem): Found => ({ item, mtime: read.mtime })
    return Object.entries(read.value).flatMap(([key, value]): Found[] => {
      if (key === "$schema") return []
      if (file === "oc" && _MACHINE_OC_KEYS.has(key)) return []
      if (file === "opencode" && _SPLIT_KEYS.has(key) && isRecord(value)) {
        return Object.entries(value).map(([name, inner]) => found(keyItem(file, [key, name], inner)))
      }
      return [found(keyItem(file, [key], value))]
    })
  })
}

function keyItem(file: KeyFile, keys: string[], value: unknown): KeyItem {
  const code =
    (keys[0] === "mcp" && isRecord(value) && (value.type === "local" || "command" in value)) || keys[0] === "plugin"
  return {
    kind: "key",
    id: `${file}:${keys.join(".")}`,
    category: file === "opencode" ? "config" : file,
    label: keys.join("."),
    code,
    file,
    path: keys,
    value,
  }
}

function filesId(category: Category, root: Root, label: string) {
  return `${category}:${root}:${label}`
}

// The id an item's own body gives it, as `collect` would build it: key items from their file and
// path, files items from their root and paths (a skill is the folder of its top SKILL.md and holds
// only files under it; any other files item is one file in its category's folder). undefined when
// the paths fit no item. Sync compares it with the manifest id before writing a peer's item.
export function derivedId(item: Item) {
  if (item.kind === "key") return keyItem(item.file, item.path, item.value).id
  const paths = item.files.map((file) => file.path)
  if (item.category === "skill") {
    const folder = paths
      .filter((file) => file.endsWith("/SKILL.md"))
      .sort((a, b) => a.length - b.length)[0]
      ?.slice(0, -"/SKILL.md".length)
    if (folder === undefined || (folder !== "skills" && !folder.startsWith("skills/"))) return undefined
    if (!paths.every((file) => file.startsWith(`${folder}/`))) return undefined
    return filesId("skill", item.root, folder.slice("skills/".length))
  }
  if (paths.length !== 1) return undefined
  const segments = paths[0].split("/")
  const category = segments.length === 1 ? "instruction" : _FILE_DIRS.find(([dir]) => dir === segments[0])?.[1]
  return category === item.category ? filesId(category, item.root, paths[0]) : undefined
}

export function keyFilePath(file: KeyFile) {
  const names = {
    opencode: ["opencode.jsonc", "opencode.json", "config.json"],
    tui: ["tui.jsonc", "tui.json"],
    oc: ["oc.json"],
  }[file]
  const candidates = names.map((name) => path.join(Global.Path.config, name))
  return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0]
}

// undefined when the file exists but cannot be read or parsed (a half-saved edit must not look
// like every key was deleted). A missing file is an empty one. A held file (or config folder) holds
// every key in it.
async function readKeyFile(file: KeyFile, held: Map<string, string>) {
  const target = keyFilePath(file)
  const stub = path.join(path.dirname(target), `.${path.basename(target)}.icloud`)
  const reason = existsSync(stub) ? "cloud placeholder" : await heldPath(target)
  if (reason) {
    held.set(`${file}:`, reason)
    return undefined
  }
  const stat = await fs.stat(target).catch(() => undefined)
  if (!stat) return { value: {} as Record<string, unknown>, mtime: 0 }
  const read = await readCached(target).catch(() => undefined)
  if (!read) return undefined
  const errors: ParseError[] = []
  const value = parse(read.data.toString("utf8"), errors, { allowTrailingComma: true })
  if (errors.length || !isRecord(value)) return undefined
  return { value, mtime: read.mtimeMs }
}

// Which source an item id belongs to: files ids are `category:root:...`, key ids `file:...`.
export function sourceOf(id: string): Source {
  const [head, second] = id.split(":")
  return (_KEY_FILES.has(head) ? head : second) as Source
}

// --- Wire form: equal on every machine for equal config ---

export function toWire(item: Item): Item {
  const home = Global.Path.home
  if (item.kind === "key") {
    // The last path segment is the key, so a top-level scalar like `githubToken` is redacted too.
    return {
      ...item,
      value: mapStrings(redact(item.value, item.path.at(-1)), (text) => rewriteHome(text, home, HOME_TOKEN)),
    }
  }
  return {
    ...item,
    files: item.files.map((file) =>
      file.text === undefined ? file : { ...file, text: rewriteHome(file.text, home, HOME_TOKEN) },
    ),
  }
}

// `local`: this machine's current item, whose secret values fill the redacted ones.
export function fromWire(item: Item, local?: Item): Item {
  const home = Global.Path.home.replaceAll("\\", "/")
  if (item.kind === "files") {
    return {
      ...item,
      files: item.files.map((file) =>
        file.text === undefined ? file : { ...file, text: file.text.replaceAll(HOME_TOKEN, home) },
      ),
    }
  }
  const value = mapStrings(item.value, (text) => text.replaceAll(HOME_TOKEN, home))
  return { ...item, value: restoreRedacted(value, local?.kind === "key" ? local.value : undefined) }
}

export function hash(item: Item) {
  if (item.kind === "key") return Hash.fast(stableJson(item.value))
  const files = [...item.files].sort((a, b) => a.path.localeCompare(b.path))
  return Hash.fast(files.map((file) => `${file.path}\0${file.text ?? file.base64 ?? ""}`).join("\0"))
}

function mapStrings(value: unknown, map: (text: string) => string): unknown {
  if (typeof value === "string") return map(value)
  if (Array.isArray(value)) return value.map((inner) => mapStrings(inner, map))
  if (!isRecord(value)) return value
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, mapStrings(inner, map)]))
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`
  if (!isRecord(value)) return JSON.stringify(value) ?? "null"
  return `{${Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`)
    .join(",")}}`
}

// --- Secrets: inline credentials never leave this machine ---

export function redact(value: unknown, key = ""): unknown {
  if (typeof value === "string") return _SECRET_KEY.test(key) && !/^\{(env|file):/.test(value) ? REDACTED : value
  if (Array.isArray(value)) return value.map((inner) => redact(inner, key))
  if (!isRecord(value)) return value
  return Object.fromEntries(Object.entries(value).map(([name, inner]) => [name, redact(inner, name)]))
}

// Redacted leaves take this machine's value at the same path, or drop out when there is none.
export function restoreRedacted(value: unknown, local: unknown): unknown {
  if (value === REDACTED) return local
  if (Array.isArray(value)) return JSON.stringify(value).includes(REDACTED) ? local : value
  if (!isRecord(value)) return value
  const localRecord = isRecord(local) ? local : {}
  return Object.fromEntries(
    Object.entries(value).flatMap(([name, inner]) => {
      const next = restoreRedacted(inner, localRecord[name])
      return next === undefined ? [] : [[name, next]]
    }),
  )
}

// --- Paths: a home folder becomes another, with forward slashes ---

export function rewriteHome(text: string, from: string, to: string) {
  const target = to.replaceAll("\\", "/")
  if (from.replaceAll("\\", "/").toLowerCase() === target.toLowerCase()) return text
  const parts = from.split(/[\\/]+/).filter(Boolean)
  const lead = /^[\\/]/.test(from) ? "[\\\\/]+" : ""
  // `(?![\w.-])`: the home folder must end there, so `C:\Users\Foster` never matches `C:\Users\FosterX`.
  const pattern = new RegExp(
    `${lead}${parts.map(escape).join("[\\\\/]+")}(?![\\w.-])((?:[\\\\/]+[^\\s"'\`<>|]*)?)`,
    "gi",
  )
  return text.replace(pattern, (_match, rest: string) => target + rest.replace(/\\+/g, "/").replace(/\/+/g, "/"))
}

// Absolute paths under our home that the text points at but this machine does not have.
export function missingPaths(text: string, home: string) {
  const target = home.replaceAll("\\", "/")
  const found = text.match(new RegExp(`${escape(target)}/[^\\s"'\`<>|,;)\\]}]*`, "gi")) ?? []
  return [...new Set(found.map((item) => item.replace(/[.:]+$/, "")))].filter((item) => !existsSync(item))
}

function escape(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

// --- Selection: tags, exclusion, picker tree ---

export function tags(item: Item): Tag[] {
  if (item.kind === "files") {
    const paths = item.files.map((file) => file.path)
    return [
      paths.some((file) => _WINDOWS_FILE.test(file)) ? "windows" : undefined,
      paths.some((file) => _POSIX_FILE.test(file)) ? "posix" : undefined,
    ].filter((tag): tag is Tag => tag !== undefined)
  }
  const local = item.path[0] === "mcp" && item.code
  return [
    _WINDOWS_PATH.test(JSON.stringify(item.value) ?? "") ? "windows" : undefined,
    local ? "localMcp" : undefined,
  ].filter((tag): tag is Tag => tag !== undefined)
}

// `exclude` holds tree keys: a prefix ending in `:` `/` `.` covers everything under it, a full id
// covers that item, `tag:<Tag>` covers every item with the tag.
export function excluded(id: string, itemTags: readonly string[], exclude: readonly string[]) {
  return exclude.some((entry) => (entry.startsWith("tag:") ? itemTags.includes(entry.slice(4)) : covers(entry, id)))
}

function covers(key: string, id: string) {
  return id === key || (/[:/.]$/.test(key) && id.startsWith(key))
}

export function excludeNode(exclude: readonly string[], node: TreeNode) {
  return [...exclude.filter((entry) => !covers(node.key, entry)), node.key]
}

// Removes the node's own entries. An excluded ancestor is replaced by the siblings along the path
// down to this node, at every level below it, so only this node comes back.
export function includeNode(exclude: readonly string[], node: TreeNode, nodes: readonly TreeNode[]) {
  if (node.key.startsWith("tag:")) return exclude.filter((entry) => entry !== node.key)
  const byKey = new Map(nodes.map((entry) => [entry.key, entry]))
  const ancestors: TreeNode[] = []
  for (let at = byKey.get(node.parent ?? ""); at; at = byKey.get(at.parent ?? "")) ancestors.unshift(at)
  const start = ancestors.findIndex((ancestor) => exclude.includes(ancestor.key))
  const kept = exclude.filter((entry) => !covers(node.key, entry))
  if (start === -1) return kept
  const siblings = ancestors.slice(start).flatMap((ancestor, index) => {
    const keep = ancestors[start + index + 1] ?? node
    return nodes.filter((entry) => entry.parent === ancestor.key && entry.key !== keep.key).map((entry) => entry.key)
  })
  return [...kept.filter((entry) => !ancestors.slice(start).some((ancestor) => ancestor.key === entry)), ...siblings]
}

type Trie = { key: string; title: string; ids: string[]; children: Map<string, Trie> }

// Category > root > folders (files) or key path (settings), then one row per tag. Levels with a
// single folder child are skipped so a one-root category lists its items directly.
export function tree(items: readonly Item[]): TreeNode[] {
  const order = Object.keys(CATEGORY_TITLE)
  const top = new Map<string, Trie>()
  const sorted = [...items].sort(
    (a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.id.localeCompare(b.id),
  )
  for (const item of sorted) {
    const head = item.kind === "files" ? `${item.category}:` : `${item.file}:`
    const segments =
      item.kind === "files" ? [item.root, ...item.id.slice(`${head}${item.root}:`.length).split("/")] : item.path
    const category: Trie = top.get(head) ?? {
      key: head,
      title: CATEGORY_TITLE[item.category],
      ids: [],
      children: new Map(),
    }
    top.set(head, category)
    category.ids.push(item.id)
    segments.reduce((level, segment, index) => {
      const key = index === segments.length - 1 ? item.id : nodeKey(item, head, segments, index)
      const node: Trie = level.children.get(key) ?? { key, title: segment, ids: [], children: new Map() }
      level.children.set(key, node)
      node.ids.push(item.id)
      return node
    }, category)
  }
  const nodes: TreeNode[] = []
  const flatten = (node: Trie, depth: number, parent?: string) => {
    nodes.push({ key: node.key, title: node.title, depth, ids: node.ids, leaf: node.children.size === 0, parent })
    for (const child of visibleChildren(node)) flatten(child, depth + 1, node.key)
  }
  for (const category of top.values()) flatten(category, 0)
  const tagged = (Object.keys(TAG_TITLE) as Tag[]).flatMap((tag): TreeNode[] => {
    const ids = sorted.filter((item) => tags(item).includes(tag)).map((item) => item.id)
    return ids.length ? [{ key: `tag:${tag}`, title: `Tag: ${TAG_TITLE[tag]}`, depth: 0, ids, leaf: false }] : []
  })
  return [...nodes, ...tagged]
}

function nodeKey(item: Item, head: string, segments: string[], index: number) {
  if (item.kind === "key") return `${head}${segments.slice(0, index + 1).join(".")}.`
  if (index === 0) return `${head}${segments[0]}:`
  return `${head}${segments[0]}:${segments.slice(1, index + 1).join("/")}/`
}

function visibleChildren(node: Trie): Trie[] {
  const children = [...node.children.values()]
  if (children.length === 1 && children[0].children.size > 0) return visibleChildren(children[0])
  return children
}

// --- Compare: incoming wire items against this machine ---

export async function compare(items: readonly Item[]) {
  const local = new Map((await collect()).items.map((item) => [item.id, item]))
  const entries = items.flatMap((wire): Entry[] => {
    const current = local.get(wire.id)
    if (current && hash(toWire(current)) === hash(wire)) return []
    const item = fromWire(wire, current)
    // A redacted secret this machine has no value for: nothing to import.
    if (item.kind === "key" && item.value === undefined) return []
    const text = item.kind === "key" ? JSON.stringify(item.value) : item.files.map((file) => file.text ?? "").join("\n")
    return [{ item, status: current ? "changed" : "new", missing: missingPaths(text ?? "", Global.Path.home) }]
  })
  return { entries, same: items.length - entries.length }
}

// --- Apply and undo ---

type BackupRecord = { files: { target: string; existed: boolean }[] }

export function importBackupRoot() {
  return path.join(Global.Path.state, "import")
}

// Writes `items` and deletes `remove` (files, or keys from their settings file). Every file it
// touches is copied first into a new folder under `backupRoot`; `undo` restores it.
export async function apply(
  items: readonly Item[],
  options: { remove?: readonly Item[]; backupRoot?: string; keep?: number } = {},
) {
  const files = new Set(
    [...items, ...(options.remove ?? [])].flatMap((item) => (item.kind === "key" ? [item.file] : [])),
  )
  const run = () => applyUnlocked(items, options)
  // Fixed order (oc, then tui) so two writers that need both never wait on each other.
  const tui = files.has("tui") ? () => Flock.withLock(TUI_CONFIG_LOCK, run) : run
  return files.has("oc") ? Flock.withLock(OC_CONFIG_LOCK, tui) : tui()
}

async function applyUnlocked(
  items: readonly Item[],
  options: { remove?: readonly Item[]; backupRoot?: string; keep?: number },
) {
  const remove = options.remove ?? []
  const writes = new Map<string, () => Promise<string | Buffer | undefined>>()
  for (const item of [...items, ...remove]) assertSafe(item)
  for (const item of items.filter((entry): entry is FilesItem => entry.kind === "files")) {
    for (const file of item.files) {
      const data = file.text ?? Buffer.from(file.base64 ?? "", "base64")
      writes.set(filePath(item.root, file.path), async () => data)
    }
  }
  for (const item of remove.filter((entry): entry is FilesItem => entry.kind === "files")) {
    for (const file of item.files) writes.set(filePath(item.root, file.path), async () => undefined)
  }
  const keyEdits = [
    ...items.filter((entry): entry is KeyItem => entry.kind === "key"),
    ...remove.filter((entry): entry is KeyItem => entry.kind === "key").map((item) => ({ ...item, value: undefined })),
  ]
  for (const file of new Set(keyEdits.map((item) => item.file))) {
    const target = keyFilePath(file)
    writes.set(target, async () => {
      // Only a missing file starts empty: treating a locked one as `{}` would replace it with just these keys.
      const text = await fs.readFile(target, "utf8").catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return "{}"
        throw error
      })
      return keyEdits
        .filter((item) => item.file === file)
        .reduce(
          (result, item) =>
            applyEdits(
              result,
              modify(result, item.path, item.value, { formattingOptions: { insertSpaces: true, tabSize: 2 } }),
            ),
          text,
        )
    })
  }

  const backupRoot = options.backupRoot ?? importBackupRoot()
  const dir = path.join(backupRoot, new Date().toISOString().replace(/[:.]/g, "-"))
  const record: BackupRecord = { files: [] }
  // All or nothing: back up, write every new file to a temp file, then put each in place. A failure
  // removes the temp files, restores the files already changed, and deletes this backup, so a retry
  // starts clean and failed attempts leave no backups behind.
  const staged: { target: string; real: string; temporary?: string }[] = []
  const changed = new Set<string>()
  try {
    await fs.mkdir(path.join(dir, "files"), { recursive: true })
    for (const [index, target] of [...writes.keys()].entries()) {
      const existed = existsSync(target)
      if (existed) await fs.copyFile(target, path.join(dir, "files", String(index)))
      record.files.push({ target, existed })
    }
    await fs.writeFile(path.join(dir, "record.json"), JSON.stringify(record, null, 2))
    const allowed = await writeRoots()
    for (const [target, data] of writes) {
      const content = await data()
      if (content === undefined) {
        staged.push({ target, real: target })
        continue
      }
      // A symlinked file (a command linked to a Claude skill) is written at its real path, so the
      // rename replaces the content and the link survives. Only inside the oc roots or a Claude
      // skills/commands folder: a link elsewhere fails the whole apply instead of being followed.
      const real = await realTarget(target)
      if (!allowed.some((root) => inside(root, real))) {
        throw new Error(
          `Refusing to write ${target}: it resolves to ${real}, outside the oc config folders and ~/.claude*/skills or commands`,
        )
      }
      await fs.mkdir(path.dirname(real), { recursive: true })
      const temporary = `${real}.tmp-${process.pid}`
      staged.push({ target, real, temporary })
      await fs.writeFile(temporary, content)
    }
    for (const entry of staged) {
      const temporary = entry.temporary
      if (temporary) {
        await retryBusy(() => fs.rename(temporary, entry.real))
        changed.add(entry.target)
        continue
      }
      await retryBusy(() => fs.rm(entry.target, { force: true }))
      changed.add(entry.target)
      // Only succeeds on an empty folder, so a removed skill does not leave its folder behind.
      await fs.rmdir(path.dirname(entry.target)).catch(() => undefined)
    }
  } catch (error) {
    await Promise.all(staged.flatMap((entry) => (entry.temporary ? [fs.rm(entry.temporary, { force: true })] : [])))
    await restore(dir, record, changed)
    await fs.rm(dir, { recursive: true, force: true })
    throw error
  }
  await pruneBackups(backupRoot, options.keep ?? _KEEP_BACKUPS)
  return { backup: dir, files: writes.size }
}

const _BUSY = new Set(["EPERM", "EBUSY", "EACCES"])

// Windows reports a file another program holds open (antivirus, indexer, editor) as busy for a
// moment; retry briefly before giving up.
async function retryBusy<T>(run: () => Promise<T>, attempt = 0): Promise<T> {
  return run().catch(async (error: NodeJS.ErrnoException) => {
    if (attempt >= 5 || !_BUSY.has(error.code ?? "")) throw error
    await Bun.sleep(100)
    return retryBusy(run, attempt + 1)
  })
}

// Items come from files and other machines: nothing may write outside its root, into its machine-only
// `local/` folder, or touch machine-only oc.json keys.
function assertSafe(item: Item) {
  if (item.kind === "files") {
    if (!_ROOTS.has(item.root)) throw new Error(`Unknown root in ${item.id}`)
    for (const file of item.files) {
      if (file.path.split("/")[0]?.toLowerCase() === _LOCAL_DIR)
        throw new Error(`${item.id} writes to local/, which is machine-only`)
      filePath(item.root, file.path)
    }
    return
  }
  if (!_KEY_FILES.has(item.file) || item.path.length === 0) throw new Error(`Unknown settings file in ${item.id}`)
  if (item.file === "oc" && _MACHINE_OC_KEYS.has(item.path[0])) throw new Error(`${item.id} is machine-only`)
}

function filePath(root: Root, rel: string) {
  const base = path.resolve(rootDir(root))
  const target = path.resolve(base, ...rel.split("/"))
  if (!inside(base, target)) throw new Error(`Unsafe path ${rel}`)
  return target
}

// True when `child` is below `parent` (case-insensitive on Windows).
function inside(parent: string, child: string) {
  const fold = (value: string) => (process.platform === "win32" ? value.toLowerCase() : value)
  const rel = path.relative(fold(parent), fold(child))
  return rel !== "" && rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel)
}

// Folders a write may land in after following links: the item roots and every ~/.claude*/skills or
// commands folder, each as given and as resolved by `realTarget` (it may not exist yet).
async function writeRoots() {
  const claude = (await fs.readdir(Global.Path.home).catch(() => [] as string[])).filter((name) =>
    name.startsWith(".claude"),
  )
  const dirs = [
    rootDir("config"),
    rootDir("legacy"),
    ...claude.flatMap((name) => ["skills", "commands"].map((dir) => path.join(Global.Path.home, name, dir))),
  ]
  const real = await Promise.all(dirs.map((dir) => realTarget(dir).catch(() => undefined)))
  return [...dirs.map((dir) => path.resolve(dir)), ...real.filter((dir) => dir !== undefined)]
}

// Where a write to `target` lands: its real path, or for a new file the real path of its nearest
// existing folder plus the rest. A link whose target is missing is refused, never replaced.
async function realTarget(target: string): Promise<string> {
  const real = await fs.realpath(target).catch(() => undefined)
  if (real) return real
  const link = await fs.lstat(target).then(
    (stat) => stat.isSymbolicLink(),
    () => false,
  )
  if (link) throw new Error(`Refusing to write ${target}: it is a link whose target is missing`)
  const parent = path.dirname(target)
  if (parent === target) return target
  return path.join(await realTarget(parent), path.basename(target))
}

async function pruneBackups(root: string, keep: number) {
  const dirs = (await fs.readdir(root).catch(() => [] as string[])).sort().reverse()
  await Promise.all(dirs.slice(keep).map((name) => fs.rm(path.join(root, name), { recursive: true, force: true })))
}

export async function lastBackup(root = importBackupRoot()) {
  const dirs = (await fs.readdir(root).catch(() => [] as string[])).sort()
  return dirs.length ? path.join(root, dirs[dirs.length - 1]) : undefined
}

// Restores one backup (default: the newest import): changed files get their old content, new
// files are removed. Returns the number of files, or undefined when there is nothing to undo.
export async function undo(dir?: string) {
  const target = dir ?? (await lastBackup())
  if (!target || !existsSync(path.join(target, "record.json"))) return undefined
  const record = JSON.parse(await fs.readFile(path.join(target, "record.json"), "utf8")) as BackupRecord
  await restore(target, record)
  await fs.rm(target, { recursive: true, force: true })
  return record.files.length
}

// Puts backed-up files back (all, or only the targets in `only`); files that did not exist go away.
async function restore(dir: string, record: BackupRecord, only?: ReadonlySet<string>) {
  for (const [index, file] of record.files.entries()) {
    if (only && !only.has(file.target)) continue
    if (!file.existed) {
      await retryBusy(() => fs.rm(file.target, { force: true }))
      continue
    }
    const real = await fs.realpath(file.target).catch(() => file.target)
    await fs.mkdir(path.dirname(real), { recursive: true })
    await retryBusy(() => fs.copyFile(path.join(dir, "files", String(index)), real))
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export * as OcItems from "./ocItems"
