import type { AccountInfo } from "@anthropic-ai/claude-agent-sdk"
import { Effect, Option, Schema } from "effect"
import { ModelV2 } from "@opencode-ai/core/model"
import { ProviderV2 } from "@opencode-ai/core/provider"
import type { Provider } from "@/provider/provider"
import type { ClaudeProbe } from "./upstream/claude/probe.js"
import { CLAUDE_AGENT_PROVIDER_ID } from "./id"
import { ClaudeAgentStorage } from "./storage"

// Ported from upstream `provider.ts`: the model list Claude Code reports, kept between starts so oc can
// list models and prices without running `claude`.

export const NPM = "@opencode-ai/claude-agent"
export const NAME = "Claude Agent"

const CatalogModel = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  efforts: Schema.Array(Schema.String),
  contextWindow: Schema.optionalKey(Schema.Number),
  resolvedModel: Schema.optionalKey(Schema.String),
  hidden: Schema.optionalKey(Schema.Boolean),
})
type CatalogModel = typeof CatalogModel.Type
const Catalog = Schema.Struct({
  priceSource: Schema.optionalKey(Schema.String),
  models: Schema.Array(CatalogModel),
})
type Catalog = typeof Catalog.Type
const CATALOG_KEY = "models"
// opencode's context size when Claude does not report one
const DEFAULT_CONTEXT = 200_000

// Mantle is Bedrock serving Anthropic's API, and opencode drops most of its `anthropic.…` IDs from Bedrock's list,
// so it uses Anthropic's prices.
const PRICE_SOURCES: Partial<Record<NonNullable<AccountInfo["apiProvider"]>, string>> = {
  firstParty: "anthropic",
  anthropicAws: "anthropic",
  anthropicGoogleCloud: "anthropic",
  mantle: "anthropic",
  bedrock: "amazon-bedrock",
  vertex: "google-vertex",
  foundry: "azure",
}

export const read = Effect.fn("ClaudeAgentCatalog.read")(function* () {
  const saved = Schema.decodeUnknownOption(Catalog)(yield* ClaudeAgentStorage.get(CATALOG_KEY))
  return Option.getOrElse(saved, (): Catalog => ({ models: [] }))
})

// Saves what a probe or a chat's new process reported. Returns whether the list changed.
export const update = Effect.fn("ClaudeAgentCatalog.update")(function* (
  probe: ClaudeProbe.Result,
  baseURL: string | undefined,
) {
  const current = yield* read()
  const source = priceSource(probe.account, baseURL)
  const next: Catalog = {
    ...(source ? { priceSource: source } : {}),
    models: fromClaude(probe.models, current.models),
  }
  if (JSON.stringify(next) === JSON.stringify(current)) return false
  yield* ClaudeAgentStorage.set(CATALOG_KEY, next)
  return true
})

// `catalog` is the models.dev provider list, used for the login's prices.
export function info(saved: Catalog, catalog: Record<string, Provider.Info>): Provider.Info {
  const prices = saved.priceSource ? catalog[saved.priceSource]?.models : undefined
  return {
    id: ProviderV2.ID.make(CLAUDE_AGENT_PROVIDER_ID),
    name: NAME,
    source: "custom",
    env: [],
    options: {},
    models: Object.fromEntries(saved.models.map((model) => [model.id, toModel(model, prices)])),
  }
}

// Claude Code lists Fable under whatever name the chat was started with, and each account caches its own list, while a
// chat or the config may hold any ID that was ever listed. So no ID is dropped, and a model already offered under one
// ID keeps it when Claude Code lists it under another (upstream 908ea3f0e0).
// Context windows only come from the full check, so a chat's startup report keeps the saved ones.
function fromClaude(models: readonly ClaudeProbe.Model[], saved: readonly CatalogModel[]): CatalogModel[] {
  // "default" follows Claude Code's own default, which can change under a running oc session
  const listed = models.filter((model) => model.value !== "default")
  const result = new Map<string, CatalogModel>()
  for (const model of listed) {
    const own = saved.find((item) => item.id === model.value)
    const offered =
      own && !own.hidden
        ? undefined
        : saved.find(
            (item) =>
              !item.hidden &&
              item.resolvedModel !== undefined &&
              item.resolvedModel === model.resolvedModel &&
              // An alias that is still listed has moved to another version, and this row is the old one
              !listed.some((other) => other.value === item.id),
          )
    const contextWindow = model.contextWindow ?? (offered ?? own)?.contextWindow
    const entry: CatalogModel = {
      id: model.value,
      name: model.displayName,
      efforts: model.supportedEffortLevels ?? [],
      ...(contextWindow !== undefined ? { contextWindow } : {}),
      ...(model.resolvedModel !== undefined ? { resolvedModel: model.resolvedModel } : {}),
    }
    if (offered) result.set(offered.id, { ...entry, id: offered.id })
    result.set(entry.id, offered ? { ...entry, hidden: true } : entry)
  }
  for (const model of saved) {
    if (!result.has(model.id)) result.set(model.id, { ...model, hidden: true })
  }
  return [...result.values()]
}

// Claude Code names a model by its `/model` picker label ("Opus 5.5", "Sonnet 4.6 (1M context)"). Every other provider
// says "Claude Opus 5.5", so a label that starts with a family gets the brand; any other label (a raw Bedrock, Vertex or
// Foundry ID, or a name the user set) stays as Claude Code gave it (upstream 7c1b4bb3e4).
const FAMILY_LABEL = /^(Opus|Sonnet|Haiku|Fable|Mythos)\b/

function modelName(label: string) {
  return FAMILY_LABEL.test(label) ? `Claude ${label}` : label
}

// A subscription covers usage, and a custom base URL or an enterprise gateway can bill anything, so they show no cost.
function priceSource(account: AccountInfo, baseURL: string | undefined) {
  if (baseURL) return
  if (account.apiProvider === undefined) return
  if (account.apiProvider === "firstParty" && account.apiKeySource === undefined) return
  return PRICE_SOURCES[account.apiProvider]
}

function toModel(model: CatalogModel, prices: Record<string, Provider.Model> | undefined): Provider.Model {
  // The 1M context version's price tiers are on the base model
  const id = (model.resolvedModel ?? model.id).replace(/\[1m\]$/, "")
  // Mantle names models `anthropic.claude-…`, and Vertex lists current models as `claude-…@default`
  const priced = prices?.[id] ?? prices?.[id.replace(/^anthropic\./, "")] ?? prices?.[`${id}@default`]
  return {
    id: ModelV2.ID.make(model.id),
    providerID: ProviderV2.ID.make(CLAUDE_AGENT_PROVIDER_ID),
    api: { id: model.id, url: "", npm: NPM },
    name: modelName(model.name),
    // oc picks the title model by family (Provider.getSmallModel).
    ...(model.id.includes("haiku") ? { family: "claude-haiku" } : {}),
    capabilities: {
      temperature: false,
      reasoning: model.efforts.length > 0,
      attachment: true,
      toolcall: true,
      input: { text: true, audio: false, image: true, video: false, pdf: true },
      output: { text: true, audio: false, image: false, video: false, pdf: false },
      interleaved: false,
    },
    cost: priced?.cost ?? { input: 0, output: 0, cache: { read: 0, write: 0 } },
    // The SDK reports context windows before a prompt, but not output limits. 0 means unknown in oc.
    limit: { context: model.contextWindow ?? DEFAULT_CONTEXT, output: 0 },
    // oc keeps a deprecated model out of its pickers and still runs chats on it
    status: model.hidden ? "deprecated" : "active",
    options: {},
    headers: {},
    release_date: "",
    variants: Object.fromEntries(model.efforts.map((effort) => [effort, { effort }])),
  }
}

export * as ClaudeAgentCatalog from "./catalog"
