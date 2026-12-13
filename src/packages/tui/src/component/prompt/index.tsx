import {
  BoxRenderable,
  RGBA,
  TextareaRenderable,
  MouseEvent,
  PasteEvent,
  decodePasteBytes,
  type KeyEvent,
  type Renderable,
} from "@opentui/core"
import type { CommandContext } from "@opentui/keymap"
import { createEffect, createMemo, onMount, createSignal, onCleanup, on, Show, Switch, Match } from "solid-js"
import { registerOpencodeSpinner } from "../register-spinner"
import path from "path"
import { fileURLToPath } from "url"
import { useLocal } from "../../context/local"
import { Flag } from "@opencode-ai/core/flag/flag"
import { tint, useTheme } from "../../context/theme"
import { EmptyBorder, SplitBorder } from "../../ui/border"
import { useTuiPaths, useTuiTerminalEnvironment } from "../../context/runtime"
import { useClipboard } from "../../context/clipboard"
import { Spinner } from "../spinner"
import { useSDK } from "../../context/sdk"
import { useRoute } from "../../context/route"
import { useProject } from "../../context/project"
import { useSync } from "../../context/sync"
import { useEvent } from "../../context/event"
import { editorSelectionKey, useEditorContext, type EditorSelection } from "../../context/editor"
import { normalizePromptContent, openEditor } from "../../editor"
import { useExit } from "../../context/exit"
import { promptOffsetWidth } from "../../prompt/display"
import { createStore, produce, unwrap } from "solid-js/store"
import { usePromptHistory, type PromptInfo } from "../../prompt/history"
import { computePromptTraits } from "../../prompt/traits"
import {
  attachmentLabel,
  deduplicateImageParts,
  expandPastedChip,
  expandPastedTextPlaceholders,
  expandTrackedPastedText,
  IMAGE_PASTE_PREVIEW_KEY,
  isPastedChipLabel,
  offsetAtCell,
  PASTE_SUMMARY_KEY,
  PROMPT_TAB_KEY,
  type PromptTabAction,
  typedSlashCommands,
} from "../../prompt/part"
import { activeCommand } from "../../prompt/slash"
import { usePromptStash } from "../../prompt/stash"
import { DialogStash } from "../dialog-stash"
import { DialogImagePreview } from "../dialog-image-preview"
import { openFolder } from "../../util/openFolder"
import { type AutocompleteRef, Autocomplete } from "./autocomplete"
import { useRenderer, useTerminalDimensions, type JSX } from "@opentui/solid"
import type { AssistantMessage, FilePart, SessionQueueUpdateData, UserMessage } from "@opencode-ai/sdk/v2"
import { Locale } from "../../util/locale"
import { contextUsage } from "../../util/contextUsage"
import { formatSubagentUsage, numberDuplicateLabels, sessionCost, subagentLabel } from "../../util/session"
import { errorMessage } from "../../util/error"
import { formatDuration, formatUsd } from "../../util/format"
import { createColors, createFrames } from "../../ui/spinner"
import { useDialog } from "../../ui/dialog"
import { DialogProvider as DialogProviderConnect } from "../dialog-provider"
import { DialogAlert } from "../../ui/dialog-alert"
import { PromptNotice, TOAST_DISPLAY_KEY, useToast } from "../../ui/toast"
import { useReviveChain } from "../../reviveChain"
import { takeNextSessionAccount } from "../../claudeCommands"
import { useKV } from "../../context/kv"
import { createFadeIn } from "../../util/signal"
import { DialogSkill } from "../dialog-skill"
import { DialogWorkspaceUnavailable } from "../dialog-workspace-unavailable"
import { useArgs } from "../../context/args"
import { OPENCODE_BASE_MODE, useBindings, useCommandShortcut, useLeaderActive, useOpencodeKeymap } from "../../keymap"
import { useTuiConfig } from "../../config"
import { usePromptWorkspace } from "./workspace"
import { usePromptMove } from "./move"
import { QueueStrip } from "./queueStrip"
import { readLocalAttachment } from "./local-attachment"
import { useLocation } from "../../context/location"
import { usePromptRef } from "../../context/prompt"
import { DialogBtw } from "../dialogBtw"
import { DialogQueue, createQueueSnapshot, queuePauseLabel } from "../dialogQueue"
import { DialogSchedule, type Schedule } from "../dialogSchedule"

registerOpencodeSpinner()

export type PromptProps = {
  sessionID?: string
  visible?: boolean
  disabled?: boolean
  onSubmit?: () => void
  ref?: (ref: PromptRef | undefined) => void
  hint?: JSX.Element
  right?: JSX.Element
  showPlaceholder?: boolean
  // The main prompt (Home, session) shows toasts above itself; other prompts leave them alone.
  notices?: boolean
  placeholders?: {
    normal?: string[]
    shell?: string[]
  }
}

function pastedFilepath(value: string, platform: string) {
  const raw = value.replace(/^['"]+|['"]+$/g, "")
  if (raw.startsWith("file://")) {
    try {
      return fileURLToPath(raw)
    } catch {}
  }
  if (platform === "win32") return raw
  return raw.replace(/\\(.)/g, "$1")
}

export type PromptRef = {
  focused: boolean
  current: PromptInfo
  set(prompt: PromptInfo): void
  reset(): void
  blur(): void
  focus(): void
  submit(): void
}

const DRAFT_RETENTION_MIN_CHARS = 20
// Prompts remount per route; the agent/model fade-in plays once per local context, not per session.
const revealedPromptMetadata = new WeakSet<object>()

function randomIndex(count: number) {
  if (count <= 0) return 0
  return Math.floor(Math.random() * count)
}

function fadeColor(color: RGBA, alpha: number) {
  return RGBA.fromValues(color.r, color.g, color.b, color.a * alpha)
}

function hasEditorRangeSelection(selection: EditorSelection["ranges"][number]) {
  return (
    selection.selection.start.line !== selection.selection.end.line ||
    selection.selection.start.character !== selection.selection.end.character
  )
}

function getEditorRangeLabel(selection: EditorSelection["ranges"][number]) {
  if (!hasEditorRangeSelection(selection)) return
  if (selection.selection.start.line === selection.selection.end.line) return `#${selection.selection.start.line}`
  return `#${selection.selection.start.line}-${selection.selection.end.line}`
}

function formatEditorContext(selection: EditorSelection) {
  const selected = selection.ranges.filter(hasEditorRangeSelection)
  if (selected.length === 0)
    return `<system-reminder>Note: The user opened the file "${selection.filePath}". This may or may not be relevant to the current task.</system-reminder>\n`

  const ranges = selected.map((range, index) => {
    const prefix = selected.length > 1 ? `Selection ${index + 1}: ` : ""
    return `Note: The user selected ${prefix}${getEditorRangeLabel(range)} from "${selection.filePath}". \`\`\`${range.text}\`\`\`\n\n`
  })

  return `<system-reminder>${ranges.join("\n")} This may or may not be relevant to the current task.</system-reminder>\n`
}

let stashed: { prompt: PromptInfo; cursor: number } | undefined

// How long after Ctrl+V a Ctrl+Enter still counts as a submit (see `pasteGrace`).
const _PASTE_GRACE_MS = 300

export function Prompt(props: PromptProps) {
  let input: TextareaRenderable
  let anchor: BoxRenderable
  const [inputTarget, setInputTarget] = createSignal<TextareaRenderable | undefined>()

  const leader = useLeaderActive()
  const local = useLocal()
  const args = useArgs()
  const paths = useTuiPaths()
  const location = useLocation()
  const terminalEnvironment = useTuiTerminalEnvironment()
  const clipboard = useClipboard()
  const sdk = useSDK()
  const editor = useEditorContext()
  const route = useRoute()
  const project = useProject()
  const sync = useSync()
  const tuiConfig = useTuiConfig()
  const dialog = useDialog()
  const promptRef = usePromptRef()
  const toast = useToast()
  const reviveChain = useReviveChain()
  const status = createMemo(() => sync.data.session_status?.[props.sessionID ?? ""] ?? { type: "idle" })
  // Esc stops the nearest running thing: this session's turn while it is busy, otherwise its busy subagents.
  const busyChildren = createMemo(() =>
    props.sessionID
      ? sync.data.session.filter(
          (item) =>
            item.parentID === props.sessionID && (sync.data.session_status?.[item.id]?.type ?? "idle") !== "idle",
        )
      : [],
  )
  const [resumes, setResumes] = createSignal<{ sessionID: string; fireAt: number }[]>([])
  const resumeAt = createMemo(() => resumes().find((entry) => entry.sessionID === props.sessionID)?.fireAt)
  const refreshResumes = () => {
    if (!props.sessionID) return
    // A failed refresh keeps the last list; the next refresh retries.
    sdk.resume
      .state()
      .then((state) => setResumes(state.entries))
      .catch(() => {})
  }
  onMount(() => {
    refreshResumes()
    const timer = setInterval(refreshResumes, 60_000)
    onCleanup(() => clearInterval(timer))
  })
  // A turn ending is when a usage-limit resume gets queued, so refresh then instead of waiting for the poll.
  createEffect(
    on(
      () => status().type,
      (type) => type === "idle" && refreshResumes(),
      { defer: true },
    ),
  )
  createEffect(on(() => props.sessionID, refreshResumes, { defer: true }))
  const queue = createQueueSnapshot(() => props.sessionID)
  // Idle is when a queued prompt gets claimed and busy is when it starts, so the strip and footer
  // follow the turn instead of waiting for the poll.
  createEffect(on(() => status().type, queue.refresh, { defer: true }))
  const queueLabel = createMemo(() => {
    const snapshot = queue.snapshot()
    if (snapshot.entries.length === 0) return undefined
    const paused = queuePauseLabel(snapshot)
    return `${snapshot.entries.length} queued${paused ? ` · ${paused}` : ""}`
  })
  const hasPending = createMemo(() => queue.snapshot().entries.some((entry) => entry.state === "pending"))
  const history = usePromptHistory()
  const stash = usePromptStash()
  const keymap = useOpencodeKeymap()
  const agentShortcut = useCommandShortcut("agent.cycle")
  const paletteShortcut = useCommandShortcut("command.palette.show")
  const scheduleShortcut = useCommandShortcut("prompt.schedule")
  const ocPaletteShortcut = useCommandShortcut("oc.settings_palette")
  const renderer = useRenderer()
  const exit = useExit()
  const dimensions = useTerminalDimensions()
  const { theme, syntax } = useTheme()
  const kv = useKV()
  // A dialog's dimmed full-screen backdrop would cover the notice, so toasts float meanwhile.
  const showsNotices = createMemo(
    () =>
      props.notices === true &&
      props.visible !== false &&
      kv.get(TOAST_DISPLAY_KEY, "prompt") !== "floating" &&
      dialog.stack.length === 0,
  )
  createEffect(() => {
    if (showsNotices()) onCleanup(toast.dock())
  })
  const animationsEnabled = createMemo(() => kv.get("animations_enabled", true))
  const list = createMemo(() => props.placeholders?.normal ?? [])
  const shell = createMemo(() => props.placeholders?.shell ?? [])
  const fileContextEnabled = createMemo(() => kv.get("file_context_enabled", true))
  const [dismissedEditorSelectionKey, setDismissedEditorSelectionKey] = createSignal<string>()
  const editorContext = createMemo(() => {
    const selection = fileContextEnabled() ? editor.selection() : undefined
    if (!selection) return
    return editorSelectionKey(selection) === dismissedEditorSelectionKey() ? undefined : selection
  })
  const editorPath = createMemo(() => editorContext()?.filePath)
  const editorSelectionLabel = createMemo(() => {
    const ranges = editorContext()?.ranges
    if (!ranges) return
    const first = ranges.find(hasEditorRangeSelection) ?? ranges[0]
    if (!first) return
    return [getEditorRangeLabel(first), ranges.length > 1 ? `+${ranges.length - 1}` : undefined]
      .filter(Boolean)
      .join(" ")
  })
  const editorFileLabel = createMemo(() => {
    const value = editorPath()
    if (!value) return
    const filename = path.basename(value)
    const file = /^index\.[^./]+$/.test(filename)
      ? [path.basename(path.dirname(value)), filename].filter(Boolean).join("/")
      : filename
    return `${file.split(path.sep).join("/")}${editorSelectionLabel() ?? ""}`
  })
  const editorFileLabelDisplay = createMemo(() => {
    const file = editorFileLabel()
    if (!file) return
    return Locale.truncateMiddle(file, Math.max(12, Math.min(48, Math.floor(dimensions().width / 3))))
  })
  const editorContextLabelState = createMemo(() => editor.labelState())
  const [auto, setAuto] = createSignal<AutocompleteRef>()
  const workspace = usePromptWorkspace(props.sessionID)
  const move = usePromptMove({ projectID: project.project, sessionID: () => props.sessionID })
  const [cursorVersion, setCursorVersion] = createSignal(0)
  const currentProviderLabel = createMemo(() => local.model.parsed().provider)
  const hasRightContent = createMemo(() => Boolean(props.right))

  function promptModelWarning() {
    toast.show({
      variant: "warning",
      message: "Connect a provider to send prompts",
      duration: 3000,
    })
    if (sync.data.provider.length === 0) {
      dialog.replace(() => <DialogProviderConnect />)
    }
  }

  function dismissEditorContext() {
    setDismissedEditorSelectionKey(editorSelectionKey(editorContext()))
    editor.clearSelection()
  }
  const fileStyleId = syntax().getStyleId("extmark.file")!
  const agentStyleId = syntax().getStyleId("extmark.agent")!
  const pasteStyleId = syntax().getStyleId("extmark.paste")!
  let promptPartTypeId = 0
  const event = useEvent()

  event.on("tui.prompt.append", (evt, { workspace }) => {
    if (workspace !== project.workspace.current()) return
    if (!input || input.isDestroyed || renderer.isDestroyed) return
    input.insertText(evt.properties.text)
    setTimeout(() => {
      // setTimeout is a workaround and needs to be addressed properly
      if (!input || input.isDestroyed || renderer.isDestroyed) return
      // stale renderable protection
      try {
        input.getLayoutNode().markDirty()
        input.gotoBufferEnd()
        renderer.requestRender()
      } catch {}
    }, 0)
  })

  createEffect(() => {
    if (!input || input.isDestroyed) return
    if (props.disabled) input.cursorColor = theme.backgroundElement
    if (!props.disabled) input.cursorColor = theme.text
    if (tuiConfig.cursor) input.cursorStyle = tuiConfig.cursor
  })

  const lastUserMessage = createMemo(() => {
    if (!props.sessionID) return undefined
    const messages = sync.data.message[props.sessionID]
    if (!messages) return undefined
    return messages.findLast((m): m is UserMessage => m.role === "user")
  })
  const active = createMemo(() =>
    props.sessionID ? activeCommand(sync.data.message[props.sessionID] ?? [], sync.data.part) : undefined,
  )

  const usage = createMemo(() => {
    if (!props.sessionID) return
    const context = contextUsage(
      sync.data.message[props.sessionID] ?? [],
      sync.data.provider,
      sync.session.get(props.sessionID)?.revert?.messageID,
    )
    if (!context) return
    const cost = sessionCost(sync.session.get(props.sessionID), (id) =>
      sync.data.session.filter((item) => item.parentID === id),
    )
    return {
      context:
        context.percent === undefined
          ? Locale.number(context.tokens)
          : `${Locale.number(context.tokens)} (${context.percent}%)`,
      cost: cost > 0 ? formatUsd(cost) : undefined,
    }
  })

  // Running direct children (busy or retrying) with loaded messages, oldest first.
  // One child gets the detailed line; several get a compact `Label-N N%` list, newest first.
  const subagentUsage = createMemo(() => {
    const sessionID = props.sessionID
    if (!sessionID || !kv.get("subagent_usage_enabled", true)) return
    const entries = sync.data.session
      .filter((item) => item.parentID === sessionID && (sync.data.session_status?.[item.id]?.type ?? "idle") !== "idle")
      .toSorted((a, b) => a.time.created - b.time.created)
      .flatMap((item) => {
        const usage = contextUsage(sync.data.message[item.id] ?? [], sync.data.provider, item.revert?.messageID)
        return usage ? [{ ...usage, label: subagentLabel(item.title) }] : []
      })
    if (entries.length === 1) return formatSubagentUsage(entries[0])
    const visible = entries.filter((item) => item.percent !== undefined)
    if (visible.length === 0) return
    const labels = numberDuplicateLabels(visible.map((item) => item.label))
    const compact = visible.map((item, index) => `${labels[index]} ${item.percent}%`).toReversed()
    const shown = compact.slice(0, 3).join(", ")
    return compact.length > 3 ? `${shown} +${compact.length - 3}` : shown
  })

  const [store, setStore] = createStore<{
    prompt: PromptInfo
    mode: "normal" | "shell"
    extmarkToPartIndex: Map<number, number>
    interrupt: number
    placeholder: number
  }>({
    placeholder: randomIndex(list().length),
    prompt: {
      input: "",
      parts: [],
    },
    mode: "normal",
    extmarkToPartIndex: new Map(),
    interrupt: 0,
  })
  let abortRequestPending = false
  let interruptTimer: ReturnType<typeof setTimeout> | undefined
  onCleanup(() => clearTimeout(interruptTimer))
  // Esc armed with a draft: Enter stops the busy turn, then sends the draft as a fresh turn. An empty draft or
  // shell mode keeps Enter's normal behavior, so a stray Enter never kills a turn.
  const interruptSendArmed = () => store.interrupt > 0 && store.mode === "normal" && store.prompt.input.trim() !== ""

  // Stops the busy turn; background subagents keep running. Resolves once the server runner is idle
  // (the abort route awaits the cancel), so a prompt sent after it starts a fresh turn. False on failure.
  async function interruptTurn() {
    setStore("interrupt", 0)
    clearTimeout(interruptTimer)
    if (!props.sessionID || abortRequestPending) return false
    abortRequestPending = true
    try {
      const result = await sdk.client.session.abort({ sessionID: props.sessionID, keepBackground: "true" })
      return !result.error
    } catch {
      return false
    } finally {
      abortRequestPending = false
    }
  }

  createEffect(
    on(
      () => props.sessionID,
      () => {
        setStore("placeholder", randomIndex(list().length))
      },
      { defer: true },
    ),
  )

  // Initialize agent/model/variant from the session record, then last user message
  let syncedAgentSessionID: string | undefined
  let syncedModelSessionID: string | undefined
  createEffect(() => {
    const sessionID = props.sessionID
    const msg = lastUserMessage()
    const session = sessionID ? sync.session.get(sessionID) : undefined

    if (sessionID !== syncedAgentSessionID && sessionID) {
      if (!local.agent.hasSession(sessionID)) {
        const name = session?.agent ?? msg?.agent
        const isPrimaryAgent = !!name && local.agent.list().some((x) => x.name === name)
        if (name && isPrimaryAgent) {
          local.agent.remember(sessionID, name)
          syncedAgentSessionID = sessionID
        } else if (session || msg) {
          syncedAgentSessionID = sessionID
        }
      } else {
        syncedAgentSessionID = sessionID
      }
    }

    if (sessionID !== syncedModelSessionID && sessionID && msg) {
      syncedModelSessionID = sessionID
      const isPrimaryAgent = !!msg.agent && local.agent.list().some((x) => x.name === msg.agent)
      if (isPrimaryAgent && !args.model && msg.model && !local.model.hasSessionOverride(sessionID)) {
        local.model.set(msg.model)
        local.model.variant.set(msg.model.variant)
      }
    }
  })

  const promptCommands = createMemo(() =>
    [
      {
        title: "Clear prompt",
        name: "prompt.clear",
        category: "Prompt",
        hidden: true,
        run: () => {
          clearPrompt()
          dialog.clear()
        },
      },
      {
        title: "Insert tab",
        name: "prompt.tab",
        category: "Prompt",
        hidden: true,
        // The oc "Tab key" setting picks the action; unknown values type a tab.
        run: () => {
          const action: PromptTabAction = kv.get(PROMPT_TAB_KEY, "text")
          if (action === "agent") return local.agent.move(1)
          if (action === "variant") return void local.model.variant.cycle()
          if (action === "favorite") return void local.model.cycleFavorite(1)
          input.insertText("\t")
        },
      },
      {
        title: "Submit prompt",
        name: "prompt.submit",
        category: "Prompt",
        hidden: true,
        run: async () => {
          if (!input.focused) return
          const handled = await submit()
          if (!handled) return

          dialog.clear()
        },
      },
      {
        title: "Send prompt and stay on Home",
        name: "prompt.submit.background",
        category: "Prompt",
        enabled: !props.sessionID && route.data.type === "home",
        run: async () => {
          if (props.sessionID || route.data.type !== "home") return
          const handled = await submit(true)
          if (handled) dialog.clear()
        },
      },
      {
        title: "Queue prompt",
        name: "prompt.queue",
        category: "Prompt",
        enabled: !!props.sessionID && !props.disabled,
        run: () => {
          void queuePrompt()
        },
      },
      {
        title: "Schedule prompt",
        name: "prompt.schedule",
        category: "Prompt",
        enabled: !!props.sessionID && !props.disabled,
        run: () => {
          if (!store.prompt.input.trim() && store.prompt.parts.length === 0) {
            toast.show({ message: "Type a prompt to schedule", variant: "warning" })
            return
          }
          dialog.replace(() => <DialogSchedule onSchedule={(schedule) => void queuePrompt(schedule)} />)
        },
      },
      {
        title: "Queued prompts",
        name: "session.queued_prompts",
        category: "Session",
        enabled: !!props.sessionID,
        run: () => {
          const sessionID = props.sessionID
          if (!sessionID) return
          dialog.replace(() => <DialogQueue sessionID={sessionID} />)
        },
      },
      {
        title: "Edit last queued prompt",
        name: "session.queued_prompt.undo",
        category: "Session",
        enabled: !!props.sessionID && !props.disabled && hasPending(),
        run: () => {
          dialog.clear()
          void unqueueLast()
        },
      },
      {
        title: "Remove editor context",
        name: "prompt.editor_context.clear",
        category: "Prompt",
        enabled: Boolean(editorContext()),
        run: () => {
          dismissEditorContext()
          dialog.clear()
        },
      },
      {
        title: "Paste",
        name: "prompt.paste",
        category: "Prompt",
        hidden: true,
        run: (ctx: CommandContext<Renderable, KeyEvent>) => {
          ctx.event.preventDefault()
          ctx.event.stopPropagation()
          return pasteFromClipboard(ctx.event)
        },
      },
      {
        title: "Interrupt session",
        name: "session.interrupt",
        category: "Session",
        hidden: true,
        enabled: status().type !== "idle" || busyChildren().length > 0,
        run: () => {
          if (auto()?.visible) return
          if (!input.focused) return
          // TODO: this should be its own command
          if (store.mode === "shell") {
            setStore("mode", "normal")
            return
          }
          if (!props.sessionID) return

          setStore("interrupt", store.interrupt + 1)

          // One timer, so an earlier press cannot disarm a later one early (Esc then Enter relies on it).
          clearTimeout(interruptTimer)
          interruptTimer = setTimeout(() => {
            setStore("interrupt", 0)
          }, 5000)

          if (store.interrupt >= 2) {
            // A busy turn stops alone and its background subagents keep running; the next double press,
            // with the turn idle, stops the subagents (full aborts, so their jobs end without a notice).
            if (status().type !== "idle") {
              void interruptTurn()
              dialog.clear()
              return
            }
            if (abortRequestPending) {
              dialog.clear()
              return
            }
            abortRequestPending = true
            const children = busyChildren()
            void Promise.all(children.map((child) => sdk.client.session.abort({ sessionID: child.id })))
              .then((results) => {
                const failed = results.filter((result) => result.error).length
                if (failed)
                  toast.show({
                    message: `Could not stop ${failed} of ${children.length} subagents`,
                    variant: "error",
                  })
              })
              .finally(() => {
                abortRequestPending = false
              })
            setStore("interrupt", 0)
          }
          dialog.clear()
        },
      },
      {
        title: "Open editor",
        category: "Session",
        name: "prompt.editor",
        slashName: "editor",
        run: async () => {
          dialog.clear()

          // replace summarized text parts with the actual text
          const text = store.prompt.parts
            .filter((p) => p.type === "text")
            .reduce((acc, p) => {
              if (!p.source) return acc
              return acc.replace(p.source.text.value, p.text)
            }, store.prompt.input)

          const nonTextParts = store.prompt.parts.filter((p) => p.type !== "text")

          const value = text
          // openEditor returns undefined without an editor, which would leave /editor silent.
          if (!process.env.VISUAL && !process.env.EDITOR) {
            toast.show({ message: "Set $VISUAL or $EDITOR to open an external editor", variant: "error" })
            return
          }
          const content = await openEditor({
            renderer,
            value,
            cwd:
              (project.instance.path().worktree === "/" ? undefined : project.instance.path().worktree) ||
              project.instance.directory() ||
              paths.cwd,
          })
          if (!content) return
          const normalized = normalizePromptContent(content)

          input.setText(normalized)

          // Update positions for nonTextParts based on their location in new content
          // Filter out parts whose virtual text was deleted
          // this handles a case where the user edits the text in the editor
          // such that the virtual text moves around or is deleted
          const updatedNonTextParts = nonTextParts
            .map((part) => {
              let virtualText = ""
              if (part.type === "file" && part.source?.text) {
                virtualText = part.source.text.value
              } else if (part.type === "agent" && part.source) {
                virtualText = part.source.value
              }

              if (!virtualText) return part

              const newStart = normalized.indexOf(virtualText)
              // if the virtual text is deleted, remove the part
              if (newStart === -1) return null

              const newEnd = newStart + virtualText.length

              if (part.type === "file" && part.source?.text) {
                return {
                  ...part,
                  source: {
                    ...part.source,
                    text: {
                      ...part.source.text,
                      start: newStart,
                      end: newEnd,
                    },
                  },
                }
              }

              if (part.type === "agent" && part.source) {
                return {
                  ...part,
                  source: {
                    ...part.source,
                    start: newStart,
                    end: newEnd,
                  },
                }
              }

              return part
            })
            .filter((part) => part !== null)

          setStore("prompt", {
            input: normalized,
            // keep only the non-text parts because the text parts were
            // already expanded inline
            parts: updatedNonTextParts,
          })
          restoreExtmarksFromParts(updatedNonTextParts)
          input.cursorOffset = Bun.stringWidth(normalized)
        },
      },
      {
        title: "Skills",
        name: "prompt.skills",
        category: "Prompt",
        slashName: "skills",
        run: () => {
          dialog.replace(() => (
            <DialogSkill
              onSelect={(skill) => {
                input.setText(`/${skill} `)
                setStore("prompt", {
                  input: `/${skill} `,
                  parts: [],
                })
                input.gotoBufferEnd()
              }}
            />
          ))
        },
      },
      {
        title: "Warp",
        desc: "Change the workspace for the session",
        name: "workspace.set",
        category: "Session",
        enabled: Flag.OPENCODE_EXPERIMENTAL_WORKSPACES,
        slashName: "warp",
        run: () => {
          workspace.open()
        },
      },
      {
        title: "Move session",
        desc: "Move to another project dir",
        name: "session.move",
        category: "Session",
        slashName: "move",
        run: () => {
          move.open()
        },
      },
    ].map((entry) => ({
      namespace: "palette",
      ...entry,
    })),
  )

  useBindings(() => ({
    commands: promptCommands(),
  }))

  useBindings(() => ({
    mode: OPENCODE_BASE_MODE,
    bindings: tuiConfig.keybinds.gather("prompt.palette", [
      "prompt.submit",
      "prompt.editor",
      "prompt.editor_context.clear",
      "prompt.stash",
      "prompt.stash.pop",
      "prompt.stash.list",
      "prompt.skills",
      "session.interrupt",
      "workspace.set",
      "session.move",
    ]),
  }))

  const ref: PromptRef = {
    get focused() {
      return input.focused
    },
    get current() {
      return store.prompt
    },
    focus() {
      input.focus()
    },
    blur() {
      input.blur()
    },
    set(prompt) {
      input.setText(prompt.input)
      setStore("prompt", prompt)
      restoreExtmarksFromParts(prompt.parts)
      input.gotoBufferEnd()
    },
    reset() {
      input.clear()
      input.extmarks.clear()
      setStore("prompt", {
        input: "",
        parts: [],
      })
      setStore("extmarkToPartIndex", new Map())
    },
    submit() {
      void submit()
    },
  }

  onMount(() => {
    const saved = stashed
    stashed = undefined
    if (store.prompt.input) return
    if (saved && saved.prompt.input) {
      input.setText(saved.prompt.input)
      setStore("prompt", saved.prompt)
      restoreExtmarksFromParts(saved.prompt.parts)
      input.cursorOffset = saved.cursor
    }
  })

  onCleanup(() => {
    if (store.prompt.input) {
      stashed = { prompt: unwrap(store.prompt), cursor: input.cursorOffset }
    }
    setInputTarget(undefined)
    props.ref?.(undefined)
  })

  createEffect(() => {
    if (!input || input.isDestroyed || renderer.isDestroyed) return
    if (props.visible === false || dialog.stack.length > 0) {
      if (input.focused) input.blur()
      return
    }

    // guarded in-tree prompt focus: only focus if still attached to renderer tree
    const isInTree = (() => {
      try {
        const search = (node: any): boolean => {
          if (node === input) return true
          for (const child of node.getChildren?.() ?? []) if (search(child)) return true
          return false
        }
        return search(renderer.root)
      } catch {
        return false
      }
    })()
    if (!isInTree) return
    // stale renderable protection: avoid focusing destroyed or detached input
    if (input.isDestroyed || renderer.isDestroyed) return
    // Slot/plugin updates can remount the background prompt while a dialog is open.
    // Keep focus with the dialog and let the prompt reclaim it after the dialog closes.
    if (!input.focused) input.focus()
  })

  createEffect(() => {
    const epoch = promptRef.focusEpoch()
    const current = inputTarget()
    if (!current || current.isDestroyed || renderer.isDestroyed || props.visible === false || dialog.stack.length > 0)
      return
    const timer = setTimeout(() => {
      if (epoch !== promptRef.focusEpoch() || current.isDestroyed || renderer.isDestroyed || dialog.stack.length > 0)
        return
      const search = (node: any): boolean => {
        if (node === current) return true
        for (const child of node.getChildren?.() ?? []) if (search(child)) return true
        return false
      }
      if (search(renderer.root)) current.focus()
    }, 0)
    onCleanup(() => clearTimeout(timer))
  })

  createEffect(() => {
    if (!input || input.isDestroyed) return
    input.traits = {
      ...input.traits,
      ...computePromptTraits({
        mode: store.mode,
        autocompleteVisible: !!auto()?.visible,
      }),
    }
  })

  function restoreExtmarksFromParts(parts: PromptInfo["parts"]) {
    input.extmarks.clear()
    setStore("extmarkToPartIndex", new Map())

    parts.forEach((part, partIndex) => {
      let start = 0
      let end = 0
      let virtualText = ""
      let styleId: number | undefined

      if (part.type === "file" && part.source?.text) {
        start = part.source.text.start
        end = part.source.text.end
        virtualText = part.source.text.value
        styleId = fileStyleId
      } else if (part.type === "agent" && part.source) {
        start = part.source.start
        end = part.source.end
        virtualText = part.source.value
        styleId = agentStyleId
      } else if (part.type === "text" && part.source?.text) {
        start = part.source.text.start
        end = part.source.text.end
        virtualText = part.source.text.value
        styleId = pasteStyleId
      }

      if (virtualText) {
        const extmarkId = input.extmarks.create({
          start,
          end,
          virtual: true,
          styleId,
          typeId: promptPartTypeId,
        })
        setStore("extmarkToPartIndex", (map: Map<number, number>) => {
          const newMap = new Map(map)
          newMap.set(extmarkId, partIndex)
          return newMap
        })
      }
    })
  }

  function syncExtmarksWithPromptParts() {
    const allExtmarks = input.extmarks.getAllForTypeId(promptPartTypeId)
    setStore(
      produce((draft) => {
        const newMap = new Map<number, number>()
        const newParts: typeof draft.prompt.parts = []

        for (const extmark of allExtmarks) {
          const partIndex = draft.extmarkToPartIndex.get(extmark.id)
          if (partIndex !== undefined) {
            const part = draft.prompt.parts[partIndex]
            if (part) {
              if (part.type === "agent" && part.source) {
                part.source.start = extmark.start
                part.source.end = extmark.end
              } else if (part.type === "file" && part.source?.text) {
                part.source.text.start = extmark.start
                part.source.text.end = extmark.end
              } else if (part.type === "text" && part.source?.text) {
                part.source.text.start = extmark.start
                part.source.text.end = extmark.end
              }
              newMap.set(extmark.id, newParts.length)
              newParts.push(part)
            }
          }
        }

        draft.extmarkToPartIndex = newMap
        draft.prompt.parts = newParts
      }),
    )
  }

  const stashCommands = createMemo(() =>
    [
      {
        title: "Stash prompt",
        name: "prompt.stash",
        category: "Prompt",
        enabled: !!store.prompt.input,
        run: () => {
          if (!store.prompt.input) return
          stash.push({
            input: store.prompt.input,
            parts: store.prompt.parts,
          })
          input.extmarks.clear()
          input.clear()
          setStore("prompt", { input: "", parts: [] })
          setStore("extmarkToPartIndex", new Map())
          dialog.clear()
        },
      },
      {
        title: "Stash pop",
        name: "prompt.stash.pop",
        category: "Prompt",
        enabled: stash.list().length > 0,
        run: () => {
          const entry = stash.pop()
          if (entry) {
            input.setText(entry.input)
            setStore("prompt", { input: entry.input, parts: entry.parts })
            restoreExtmarksFromParts(entry.parts)
            input.gotoBufferEnd()
          }
          dialog.clear()
        },
      },
      {
        title: "Stash list",
        name: "prompt.stash.list",
        category: "Prompt",
        enabled: stash.list().length > 0,
        run: () => {
          dialog.replace(() => (
            <DialogStash
              onSelect={(entry) => {
                input.setText(entry.input)
                setStore("prompt", { input: entry.input, parts: entry.parts })
                restoreExtmarksFromParts(entry.parts)
                input.gotoBufferEnd()
              }}
            />
          ))
        },
      },
    ].map((entry) => ({
      namespace: "palette",
      ...entry,
    })),
  )

  useBindings(() => ({
    commands: stashCommands(),
  }))

  useBindings(() => {
    return {
      target: inputTarget,
      enabled: inputTarget() !== undefined && !props.disabled,
      bindings: tuiConfig.keybinds.get("prompt.paste"),
    }
  })

  // A fast Ctrl+V then Enter often arrives as Ctrl+Enter because Ctrl is still held, and Ctrl+Enter
  // inserts a newline. Until the paste lands and at least _PASTE_GRACE_MS has passed, it submits.
  const [pasteGrace, setPasteGrace] = createSignal(false)
  let pasteGraceID = 0
  function startPasteGrace() {
    const id = ++pasteGraceID
    setPasteGrace(true)
    const minimum = new Promise((resolve) => setTimeout(resolve, _PASTE_GRACE_MS))
    void Promise.allSettled([minimum, pasting]).then(() => {
      if (id === pasteGraceID) setPasteGrace(false)
    })
  }

  // Targeted so Ctrl+Enter on Home wins over the managed textarea's input.newline.
  useBindings(() => {
    return {
      target: inputTarget,
      enabled:
        inputTarget() !== undefined &&
        !props.disabled &&
        !props.sessionID &&
        route.data.type === "home" &&
        !pasteGrace(),
      bindings: tuiConfig.keybinds.get("prompt.submit.background"),
    }
  })

  // Ctrl+Enter right after Ctrl+V is a plain submit with Ctrl still held (see `startPasteGrace`).
  useBindings(() => {
    return {
      target: inputTarget,
      enabled: inputTarget() !== undefined && !props.disabled && pasteGrace(),
      bindings: [{ key: "ctrl+return", desc: "Submit after paste", group: "Prompt", cmd: "prompt.submit" }],
    }
  })

  // Targeted so Alt+Enter queues in a session, while Home keeps its newline binding.
  useBindings(() => {
    return {
      target: inputTarget,
      enabled: inputTarget() !== undefined && !props.disabled && !!props.sessionID,
      bindings: [...tuiConfig.keybinds.get("prompt.queue"), ...tuiConfig.keybinds.get("prompt.schedule")],
    }
  })

  useBindings(() => {
    return {
      target: inputTarget,
      enabled: inputTarget() !== undefined && !props.disabled && store.prompt.input !== "",
      bindings: tuiConfig.keybinds.get("prompt.clear"),
    }
  })

  // Hidden while autocomplete is open so Tab still completes the selected item.
  useBindings(() => {
    return {
      target: inputTarget,
      enabled: inputTarget() !== undefined && !props.disabled && !auto()?.visible,
      bindings: tuiConfig.keybinds.get("prompt.tab"),
    }
  })

  useBindings(() => {
    return {
      target: inputTarget,
      enabled: (() => {
        cursorVersion()
        return (
          inputTarget() !== undefined &&
          !props.disabled &&
          store.mode === "normal" &&
          !auto()?.visible &&
          input?.visualCursor.offset === 0
        )
      })(),
      bindings: [
        {
          key: "!",
          desc: "Shell mode",
          group: "Prompt",
          cmd: () => {
            setStore("placeholder", randomIndex(shell().length))
            setStore("mode", "shell")
          },
        },
      ],
    }
  })

  useBindings(() => {
    return {
      target: inputTarget,
      enabled: inputTarget() !== undefined && store.mode === "shell",
      bindings: [{ key: "escape", desc: "Exit shell mode", group: "Prompt", cmd: () => setStore("mode", "normal") }],
    }
  })

  useBindings(() => {
    return {
      target: inputTarget,
      enabled: (() => {
        cursorVersion()
        return inputTarget() !== undefined && store.mode === "shell" && input?.visualCursor.offset === 0
      })(),
      bindings: [{ key: "backspace", desc: "Exit shell mode", group: "Prompt", cmd: () => setStore("mode", "normal") }],
    }
  })

  useBindings(() => {
    return {
      target: inputTarget,
      enabled: (() => {
        cursorVersion()
        return inputTarget() !== undefined && !props.disabled && !auto()?.visible && input !== undefined
      })(),
      commands: [
        {
          name: "prompt.history.previous",
          title: "Previous prompt history",
          category: "Prompt",
          run() {
            if (input.cursorOffset !== 0) {
              if (input.scrollY + input.visualCursor.visualRow === 0) input.cursorOffset = 0
              return false
            }

            const item = history.move(-1, input.plainText)
            if (!item) return false
            input.setText(item.input)
            setStore("prompt", item)
            setStore("mode", item.mode ?? "normal")
            restoreExtmarksFromParts(item.parts)
            input.cursorOffset = 0
          },
        },
      ],
      bindings: tuiConfig.keybinds.get("prompt.history.previous"),
    }
  })

  useBindings(() => {
    return {
      target: inputTarget,
      enabled: (() => {
        cursorVersion()
        return inputTarget() !== undefined && !props.disabled && !auto()?.visible && input !== undefined
      })(),
      commands: [
        {
          name: "prompt.history.next",
          title: "Next prompt history",
          category: "Prompt",
          run() {
            if (input.cursorOffset !== input.plainText.length) {
              if (
                input.scrollY + input.visualCursor.visualRow ===
                Math.max(0, input.editorView.getTotalVirtualLineCount() - 1)
              )
                input.cursorOffset = input.plainText.length
              return false
            }

            const item = history.move(1, input.plainText)
            if (!item) return false
            input.setText(item.input)
            setStore("prompt", item)
            setStore("mode", item.mode ?? "normal")
            restoreExtmarksFromParts(item.parts)
            input.cursorOffset = input.plainText.length
          },
        },
      ],
      bindings: tuiConfig.keybinds.get("prompt.history.next"),
    }
  })

  // The draft as it is sent: pasted text expanded inline, attachments kept, and any editor selection first.
  function outgoingParts() {
    const pastes = input.extmarks.getAllForTypeId(promptPartTypeId).flatMap((extmark) => {
      const partIndex = store.extmarkToPartIndex.get(extmark.id)
      const part = partIndex === undefined ? undefined : store.prompt.parts[partIndex]
      if (part?.type !== "text") return []
      return [{ start: extmark.start, end: extmark.end, text: part.text }]
    })
    const inputText = expandTrackedPastedText(store.prompt.input, pastes)

    // Filter out text parts (pasted content) since they're now expanded inline
    const nonTextParts = deduplicateImageParts(store.prompt.parts.filter((part) => part.type !== "text"))

    const editorSelection = editorContext()
    const editorParts =
      editorSelection && editor.labelState() === "pending"
        ? [
            {
              type: "text" as const,
              text: formatEditorContext(editorSelection),
              synthetic: true,
              metadata: {
                kind: "editor_context",
                source: editorSelection.source ?? "editor",
                filePath: editorSelection.filePath,
                ranges: editorSelection.ranges,
              },
            },
          ]
        : []
    const commands = typedSlashCommands(store.prompt.input, pastes, sync.data.command)
    return { inputText, nonTextParts, editorParts, commands }
  }

  // 2+ commands: one queue entry per step, which the server drain sends in order (never a steer).
  // Editor context and attachments go with the first step; `split` marks the later ones.
  function stepEntries(
    steps: { command?: string; text: string }[],
    parts: Pick<ReturnType<typeof outgoingParts>, "editorParts" | "nonTextParts">,
    target: { agent: string; model: { providerID: string; modelID: string }; variant?: string },
  ) {
    return steps.map((step, index) => ({
      ...target,
      parts: [
        ...(index ? [] : parts.editorParts),
        ...(step.text ? [{ type: "text" as const, text: step.text }] : []),
        ...(index ? [] : parts.nonTextParts.filter((part) => !step.command || part.type === "file")),
      ],
      ...(step.command && { commands: [step.command] }),
      ...(index > 0 && { split: true }),
    }))
  }

  async function addEntries(
    sessionID: string,
    entries: readonly Omit<Extract<NonNullable<SessionQueueUpdateData["body"]>, { type: "add" }>, "type">[],
  ) {
    if (!entries[0]) return
    await sdk.client.session.queue.update(
      {
        sessionID,
        body:
          entries.length === 1
            ? { type: "add", ...entries[0] }
            : { type: "batch", entries: [entries[0], ...entries.slice(1)] },
      },
      { throwOnError: true },
    )
  }

  // Alt+Enter in a session: the draft joins the session queue instead of steering the running turn.
  // With a schedule it waits for its time instead, and may go to a fork or a new session.
  // The draft is taken and cleared at the key press; adds go out one at a time so presses made while
  // an earlier add is in flight are kept, in press order. Awaiting only during a paste keeps the take
  // synchronous, so keys typed right after the press cannot join this draft.
  let queueSends: Promise<unknown> = Promise.resolve()
  async function queuePrompt(schedule?: Schedule) {
    if (pastesReading) await pasting
    const send = takeQueued(schedule)
    if (!send) return false
    queueSends = queueSends.then(send)
    return true
  }

  // Cancels the newest pending queued prompt and appends its text to the input. Queue entries only
  // expose text, so prompts with attachments stay in the queue rather than losing their files.
  async function unqueueLast() {
    const sessionID = props.sessionID
    if (!sessionID || props.disabled) return
    // An add still in flight is the entry the user means.
    await queueSends
    const entry = queue.snapshot().entries.findLast((item) => item.state === "pending")
    if (!entry) return toast.show({ message: "No queued prompt to edit", variant: "warning" })
    if (entry.attachments > 0) {
      return toast.show({
        message: "Last queued prompt has attachments: edit it in Queued prompts",
        variant: "warning",
      })
    }
    if (store.mode === "shell") {
      return toast.show({ message: "Leave shell mode to edit a queued prompt", variant: "warning" })
    }
    const cancelled = await sdk.client.session.queue
      .update({ sessionID, body: { type: "cancel", id: entry.id } }, { throwOnError: true })
      .then(
        () => true,
        (error) => {
          toast.show({ title: "Queue change failed", message: errorMessage(error), variant: "error" })
          return false
        },
      )
    queue.refresh()
    if (!cancelled || !input || input.isDestroyed) return
    input.gotoBufferEnd()
    input.insertText(input.plainText ? `\n${entry.text}` : entry.text)
    input.focus()
  }

  // onContentChange is async: an IME's last composed character (e.g. Korean hangul) or keys typed just
  // before a send may not be in the store yet, so read plainText directly before any downstream reads.
  function syncDraft() {
    if (!input || input.isDestroyed || input.plainText === store.prompt.input) return
    setStore("prompt", "input", input.plainText)
    syncExtmarksWithPromptParts()
  }

  // Validates and clears the draft synchronously; returns the add to send, or undefined.
  function takeQueued(schedule?: Schedule) {
    const sessionID = props.sessionID
    if (!sessionID || props.disabled) return
    syncDraft()
    if (store.mode === "shell") {
      toast.show({ message: "Shell commands cannot be queued", variant: "warning" })
      return
    }
    const trimmed = store.prompt.input.trim()
    const { inputText, nonTextParts, editorParts, commands } = outgoingParts()
    // TUI commands (`/btw`) act now; server commands and revive chains wait. A queued chain is handed to
    // a TUI at the front of the queue (`reviveChain.watchQueued`), so it cannot go to a fork or later.
    if (commands.chain && schedule) {
      toast.show({ message: "Revive chains cannot be scheduled", variant: "warning" })
      return
    }
    if (commands.steps && schedule) {
      toast.show({ message: "Multi-command messages cannot be scheduled", variant: "warning" })
      return
    }
    if (trimmed.startsWith("/") && !commands.names.length && !commands.chain) {
      toast.show({ message: "Only server commands can be queued", variant: "warning" })
      return
    }
    if (!trimmed && store.prompt.parts.length === 0) return
    const agent = local.agent.current()
    const selectedModel = local.model.current()
    if (!agent || !selectedModel) return
    // Split like submit: a command entry holds its request text, editor context, and files only. A chain
    // keeps every attachment, as its plain prompt steps send them.
    const chain = commands.chain
    const parts = chain
      ? [...editorParts, ...nonTextParts]
      : commands.names.length
        ? [
            ...editorParts,
            ...(commands.arguments ? [{ type: "text" as const, text: commands.arguments }] : []),
            ...nonTextParts.filter((part) => part.type === "file"),
          ]
        : [...editorParts, { type: "text" as const, text: inputText }, ...nonTextParts]
    const target = {
      agent: agent.name,
      model: { providerID: selectedModel.providerID, modelID: selectedModel.modelID },
      variant: local.model.variant.current(),
    }
    const entries =
      commands.steps && !chain
        ? stepEntries(commands.steps, { editorParts, nonTextParts }, target)
        : [
            {
              ...target,
              parts,
              ...(chain ? { chain: chain.steps } : commands.names.length && { commands: commands.names }),
              ...schedule,
            },
          ]
    // A copy: clearing the store below merges into the object `unwrap` returns.
    const draft = { ...unwrap(store.prompt) }

    if (editorParts.length > 0) editor.markSelectionSent()
    history.append({ ...store.prompt, mode: store.mode })
    input.extmarks.clear()
    setStore("prompt", { input: "", parts: [] })
    setStore("extmarkToPartIndex", new Map())
    if (!input.isDestroyed) input.clear()
    if (!schedule) flashQueued()

    return async () => {
      const queued = await addEntries(sessionID, entries).then(
        () => true,
        (error) => {
          toast.show({
            title: schedule ? "Failed to schedule prompt" : "Failed to queue prompt",
            message: errorMessage(error),
            variant: "error",
          })
          return false
        },
      )
      await queue.refresh()
      if (!queued) {
        // Newer typing wins; the failed draft is still in history.
        if (props.sessionID === sessionID && !input.isDestroyed && !store.prompt.input) ref.set(draft)
        return
      }
      if (chain) void reviveChain.watchQueued(sessionID).catch((error: unknown) => toast.error(error))
      if (schedule)
        toast.show({ message: `Scheduled for ${Locale.todayTimeOrDateTime(schedule.runAt)}`, variant: "success" })
    }
  }

  // A short accent flash on the prompt border confirms the queue took the draft.
  const [queuedFlash, setQueuedFlash] = createSignal(false)
  let queuedFlashTimer: ReturnType<typeof setTimeout> | undefined
  function flashQueued() {
    if (!animationsEnabled()) return
    clearTimeout(queuedFlashTimer)
    setQueuedFlash(true)
    queuedFlashTimer = setTimeout(() => setQueuedFlash(false), 600)
  }
  onCleanup(() => clearTimeout(queuedFlashTimer))

  // Clipboard and file reads make pastes async. A submit that starts while one is still reading
  // waits for it; otherwise the draft goes out without the attachment, which lands in the next draft.
  let pasting = Promise.resolve()
  let pastesReading = 0
  function trackPaste(task: () => Promise<void>) {
    const run = task()
    pastesReading++
    pasting = Promise.allSettled([pasting, run]).then(() => {})
    void run.finally(() => pastesReading--).catch(() => {})
    return run
  }

  // The trigger is the user's key press or bracketed paste; a command dispatched by name reads nothing.
  function pasteFromClipboard(trigger: KeyEvent | PasteEvent) {
    const run = trackPaste(async () => {
      const content = await clipboard.read?.(trigger)
      if (content?.mime.startsWith("image/")) {
        await pasteAttachment({
          filename: content.filepath ? path.basename(content.filepath) : "clipboard",
          filepath: content.filepath,
          mime: content.mime,
          content: content.data,
        })
        return
      }
      if (content?.mime === "text/plain") {
        await pasteInputText(content.data)
      }
    })
    startPasteGrace()
    return run
  }

  let submitting = false
  async function submit(stayHome = false) {
    // Prevent overlapping invocations (e.g. a double-pressed Enter, or the
    // input's native onSubmit racing another dispatch). Without this guard,
    // a second call slips past the empty-input check before the first call
    // clears `store.prompt.input`, then awaits its own `session.create` and
    // ultimately reads the now-empty store - sending a phantom empty prompt
    // to a freshly created session.
    if (submitting) return false
    submitting = true
    try {
      await pasting
      // Esc then Enter: stop the running turn, then send the draft as a new turn instead of a steer.
      syncDraft()
      if (props.sessionID && status().type !== "idle" && interruptSendArmed()) {
        if (!(await interruptTurn())) {
          toast.show({ message: "Could not stop the turn; your message was not sent", variant: "error" })
          return false
        }
      }
      return await submitInner(stayHome)
    } finally {
      submitting = false
    }
  }

  async function submitInner(stayHome = false) {
    workspace.clearNotice()
    syncDraft()
    if (props.disabled) return false
    if (workspace.creating() || move.creating()) return false
    if (auto()?.visible) return false
    if (!store.prompt.input) return false
    const agent = local.agent.current()
    if (!agent) return false
    const trimmed = store.prompt.input.trim()
    if (trimmed === "exit" || trimmed === "quit" || trimmed === ":q") {
      void exit()
      return true
    }
    const selectedModel = local.model.current()
    if (!selectedModel) {
      void promptModelWarning()
      return false
    }

    const workspaceSession = props.sessionID ? sync.session.get(props.sessionID) : undefined
    const workspaceID = workspaceSession?.workspaceID
    const workspaceStatus = workspaceID ? (project.workspace.status(workspaceID) ?? "error") : undefined
    if (props.sessionID && workspaceID && workspaceStatus !== "connected") {
      dialog.replace(() => (
        <DialogWorkspaceUnavailable
          onRestore={() => {
            workspace.open()
            return false
          }}
        />
      ))
      return false
    }

    const variant = local.model.variant.current()
    // /btw is answered in a dialog, so the draft stays in the prompt and nothing enters history.
    const aside = store.mode === "normal" ? trimmed.match(/^\/btw(?:\s+([\s\S]*))?$/) : null
    if (aside) {
      if (!props.sessionID) {
        toast.show({ message: "Open a session first", variant: "warning" })
        return false
      }
      if (store.prompt.parts.length > 0) {
        toast.show({ message: "/btw takes plain text only", variant: "warning" })
        return false
      }
      const target = { sessionID: props.sessionID, model: selectedModel, agent: agent.name, variant }
      const question = aside[1]?.trim()
      dialog.replace(() => <DialogBtw target={target} question={question || undefined} />)
      return false
    }

    // A lone revive from Home needs no session; creating one would leave an empty chat behind.
    const lone = props.sessionID || store.mode !== "normal" ? undefined : outgoingParts().commands.chain?.steps
    if (lone?.length === 1 && lone[0].type === "revive") {
      history.append({ ...store.prompt, mode: store.mode })
      ref.reset()
      void reviveChain.revive(lone[0].mode, undefined)
      return true
    }

    let sessionID = props.sessionID
    let finishMoveProgress = false
    if (sessionID == null) {
      const selectedWorkspace = workspace.selection()
      const workspaceID = selectedWorkspace?.type === "existing" ? selectedWorkspace.workspaceID : undefined

      const directory = await move.getDirectory(store.prompt.input)
      if (move.pending() && !directory) return false
      finishMoveProgress = Boolean(move.progress())

      const res = await sdk.client.session.create({
        directory,
        workspace: workspaceID,
        agent: agent.name,
        ...(process.env.OC_AUTO_RENAME === "1" && { metadata: { ocAutoRename: { state: "pending" } } }),
        model: {
          providerID: selectedModel.providerID,
          id: selectedModel.modelID,
          variant,
        },
      })

      if (res.error) {
        if (finishMoveProgress) move.finishSubmit()
        console.log("Creating a session failed:", res.error)

        toast.show({
          message: "Creating a session failed. Open console for more details.",
          variant: "error",
        })

        return true
      }

      sessionID = res.data.id
      await local.model.attachSessionOverride(sessionID)
      await local.agent.attachSession(sessionID)
      // Pinned before the first turn starts; on failure the session runs on the global account.
      const account = takeNextSessionAccount()
      if (account) await sdk.claudeAccount.set(account, sessionID).catch(toast.error)
    }

    const { inputText, nonTextParts, editorParts, commands } = outgoingParts()

    // Capture mode before it gets reset
    const currentMode = store.mode

    if (store.mode === "shell") {
      move.startSubmit()
      void sdk.client.session
        .shell(
          {
            sessionID,
            agent: agent.name,
            model: {
              providerID: selectedModel.providerID,
              modelID: selectedModel.modelID,
            },
            command: inputText,
          },
          { throwOnError: true },
        )
        .catch((error) => {
          toast.show({ title: "Failed to run shell command", message: errorMessage(error), variant: "error" })
        })
      setStore("mode", "normal")
    } else if (commands.chain) {
      move.startSubmit()
      // Runs past this submit: each step waits for the previous turn, a revive hands the rest on.
      void reviveChain.run(
        sessionID,
        { ...commands.chain, done: [], request: "" },
        { agent: agent.name, model: selectedModel, variant },
        { editor: editorParts, attachments: nonTextParts },
      )
      if (editorParts.length > 0) editor.markSelectionSent()
    } else if (commands.steps) {
      move.startSubmit()
      const draft = { ...unwrap(store.prompt) }
      const target = {
        agent: agent.name,
        model: { providerID: selectedModel.providerID, modelID: selectedModel.modelID },
        variant,
      }
      const entries = stepEntries(commands.steps, { editorParts, nonTextParts }, target)
      queueSends = queueSends.then(() =>
        addEntries(sessionID, entries)
          .catch((error) => {
            toast.show({ title: "Failed to queue commands", message: errorMessage(error), variant: "error" })
            if (input.isDestroyed || store.prompt.input) return
            ref.set(draft)
          })
          .finally(queue.refresh),
      )
      if (editorParts.length > 0) editor.markSelectionSent()
    } else if (commands.names.length) {
      move.startSubmit()
      const draft = unwrap(store.prompt)
      void sdk.client.session
        .command(
          {
            sessionID,
            command: commands.names[0],
            arguments: commands.arguments,
            agent: agent.name,
            model: `${selectedModel.providerID}/${selectedModel.modelID}`,
            variant,
            parts: [...editorParts, ...nonTextParts.filter((x) => x.type === "file")],
          },
          { throwOnError: true },
        )
        .catch((error) => {
          toast.show({ title: "Failed to send command", message: errorMessage(error), variant: "error" })
          // Keep newer typing intact; the original submission is also in prompt history.
          if (input.isDestroyed || store.prompt.input) return
          ref.set(draft)
        })
      if (editorParts.length > 0) editor.markSelectionSent()
    } else {
      move.startSubmit()
      sdk.client.session
        .prompt(
          {
            sessionID,
            ...selectedModel,
            agent: agent.name,
            model: selectedModel,
            variant,
            parts: [
              ...editorParts,
              {
                type: "text",
                text: inputText,
              },
              ...nonTextParts,
            ],
          },
          { throwOnError: true },
        )
        .catch((error) => {
          toast.show({
            title: "Failed to send prompt",
            message: errorMessage(error),
            variant: "error",
          })
        })
      if (editorParts.length > 0) editor.markSelectionSent()
    }
    history.append({
      ...store.prompt,
      mode: currentMode,
    })
    input.extmarks.clear()
    setStore("prompt", {
      input: "",
      parts: [],
    })
    setStore("extmarkToPartIndex", new Map())
    props.onSubmit?.()

    // temporary hack to make sure the message is sent
    // no prompt replay: navigation only, no automatic reprompt
    if (!props.sessionID && !stayHome) {
      if (editorParts.length > 0) editor.preserveSelectionFromNewSession()
      setTimeout(() => {
        if (renderer.isDestroyed) return
        route.navigate({
          type: "session",
          sessionID,
        })
      }, 50)
    }
    if (!input.isDestroyed) input.clear()
    if (stayHome && !input.isDestroyed) {
      input.focus()
      toast.show({ message: "Started new session", variant: "info" })
    }
    if (finishMoveProgress) move.finishSubmit()
    return true
  }

  function pasteText(text: string, virtualText: string) {
    const currentOffset = input.cursorOffset
    const extmarkStart = currentOffset
    const extmarkEnd = extmarkStart + promptOffsetWidth(virtualText)

    input.insertText(virtualText + " ")

    const extmarkId = input.extmarks.create({
      start: extmarkStart,
      end: extmarkEnd,
      virtual: true,
      styleId: pasteStyleId,
      typeId: promptPartTypeId,
    })

    setStore(
      produce((draft) => {
        const partIndex = draft.prompt.parts.length
        draft.prompt.parts.push({
          type: "text" as const,
          text,
          source: {
            text: {
              start: extmarkStart,
              end: extmarkEnd,
              value: virtualText,
            },
          },
        })
        draft.extmarkToPartIndex.set(extmarkId, partIndex)
      }),
    )
  }

  // Backspace at a `[Pasted ~N lines]` chip's end turns it back into editable text.
  function expandPastedChipEndingAt(offset: number) {
    for (const extmark of input.extmarks.getAllForTypeId(promptPartTypeId)) {
      if (extmark.end !== offset) continue
      const part = store.prompt.parts[store.extmarkToPartIndex.get(extmark.id) ?? -1]
      if (part?.type !== "text" || !part.source?.text || !isPastedChipLabel(part.source.text.value)) continue
      return expandPastedChip(input, extmark.id, part.text)
    }
    return false
  }

  async function pasteInputText(text: string) {
    const normalizedText = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n")
    const pastedContent = normalizedText.trim()
    const filepath = pastedFilepath(pastedContent, terminalEnvironment.platform)
    const isUrl = /^(https?):\/\//.test(filepath)
    if (!isUrl) {
      const attachment = await readLocalAttachment(filepath)
      const filename = path.basename(filepath)
      if (attachment?.type === "text") {
        pasteText(attachment.content, `[SVG: ${filename ?? "image"}]`)
        return
      }
      if (attachment?.type === "binary") {
        await pasteAttachment({
          filename,
          filepath,
          mime: attachment.mime,
          content: Buffer.from(attachment.content).toString("base64"),
        })
        return
      }
    }

    const lineCount = (pastedContent.match(/\n/g)?.length ?? 0) + 1
    if ((lineCount >= 3 || pastedContent.length > 150) && kv.get(PASTE_SUMMARY_KEY, false)) {
      pasteText(pastedContent, `[Pasted ~${lineCount} lines]`)
      return
    }

    input.insertText(normalizedText)

    setTimeout(() => {
      if (!input || input.isDestroyed) return
      input.getLayoutNode().markDirty()
      renderer.requestRender()
    }, 0)
  }

  async function pasteAttachment(file: { filename?: string; filepath?: string; content: string; mime: string }) {
    const currentOffset = input.cursorOffset
    const extmarkStart = currentOffset
    const url = `data:${file.mime};base64,${file.content}`
    const virtualText = attachmentLabel(store.prompt.parts, { mime: file.mime, url, filename: file.filename })
    const extmarkEnd = extmarkStart + virtualText.length
    const textToInsert = virtualText + " "

    input.insertText(textToInsert)

    const extmarkId = input.extmarks.create({
      start: extmarkStart,
      end: extmarkEnd,
      virtual: true,
      styleId: pasteStyleId,
      typeId: promptPartTypeId,
    })

    const part: Omit<FilePart, "id" | "messageID" | "sessionID"> = {
      type: "file" as const,
      mime: file.mime,
      filename: file.filename,
      url,
      source: {
        type: "file",
        path: file.filepath ?? file.filename ?? "",
        text: {
          start: extmarkStart,
          end: extmarkEnd,
          value: virtualText,
        },
      },
    }
    setStore(
      produce((draft) => {
        const partIndex = draft.prompt.parts.length
        draft.prompt.parts.push(part)
        draft.extmarkToPartIndex.set(extmarkId, partIndex)
      }),
    )
    // No preview when a submit is already waiting on this paste: the draft goes out with it.
    if (!file.mime.startsWith("image/") || submitting || !kv.get(IMAGE_PASTE_PREVIEW_KEY, false)) return
    previewImage(virtualText, file.filename, file.content)
  }

  function previewImage(label: string, filename: string | undefined, data: string) {
    dialog.replace(() => <DialogImagePreview label={label} filename={filename ?? "clipboard"} data={data} />)
  }

  // Left click on an `[Image N]` chip previews that image. Drags that select text are left alone.
  function previewImageChipAt(event: MouseEvent) {
    if (event.button !== 0 || input.hasSelection()) return
    const offset = offsetAtCell(input, event.x, event.y)
    if (offset === undefined) return
    const extmark = input.extmarks.getAtOffset(offset).find((mark) => mark.typeId === promptPartTypeId)
    const part = extmark && store.prompt.parts[store.extmarkToPartIndex.get(extmark.id) ?? -1]
    if (part?.type !== "file" || !part.mime.startsWith("image/")) return
    const base64 = part.url.indexOf(";base64,")
    if (!part.url.startsWith("data:") || base64 < 0) return
    previewImage(part.source?.text.value ?? "Image", part.filename, part.url.slice(base64 + ";base64,".length))
  }

  function clearPrompt() {
    if (store.prompt.input.trim().length >= DRAFT_RETENTION_MIN_CHARS || store.prompt.parts.length > 0) {
      history.append({
        ...store.prompt,
        mode: store.mode,
      })
    }
    input.clear()
    input.extmarks.clear()
    setStore("prompt", {
      input: "",
      parts: [],
    })
    setStore("extmarkToPartIndex", new Map())
  }

  const highlight = createMemo(() => {
    if (leader()) return theme.border
    if (store.mode === "shell") return theme.primary
    const agent = local.agent.current()
    if (!agent) return theme.border
    return local.agent.color(agent.name)
  })

  const showVariant = createMemo(() => {
    const variants = local.model.variant.list()
    if (variants.length === 0) return false
    const current = local.model.variant.current()
    return !!current
  })

  const animateMetadata = !revealedPromptMetadata.has(local)
  const metadataAnimationsEnabled = () => animationsEnabled() && animateMetadata
  const agentMetaAlpha = createFadeIn(() => !!local.agent.current(), metadataAnimationsEnabled)
  const modelMetaAlpha = createFadeIn(
    () => !!local.agent.current() && store.mode === "normal",
    metadataAnimationsEnabled,
  )
  const variantMetaAlpha = createFadeIn(
    () => !!local.agent.current() && store.mode === "normal" && showVariant(),
    metadataAnimationsEnabled,
  )
  createEffect(() => {
    if (local.agent.current()) revealedPromptMetadata.add(local)
  })
  const borderHighlight = createMemo(() =>
    queuedFlash() ? theme.accent : tint(theme.border, highlight(), agentMetaAlpha()),
  )

  const narrow = createMemo(() => dimensions().width < 44)
  const [locationWidth, setLocationWidth] = createSignal(dimensions().width)
  const [locationHovered, setLocationHovered] = createSignal(false)

  // Footer path: left click copies it, right click opens it in the system file manager.
  function onLocationMouseUp(event: MouseEvent) {
    if (renderer.getSelection()?.getSelectedText()) return
    const directory = location()?.directory ?? paths.cwd
    if (event.button === 2) {
      openFolder(directory).catch(() => toast.show({ message: `Could not open ${directory}`, variant: "error" }))
      return
    }
    if (event.button !== 0) return
    clipboard
      .write?.(directory)
      .then(() => toast.show({ message: `Copied ${directory}`, variant: "success" }))
      .catch(() => toast.show({ message: "Failed to copy path", variant: "error" }))
  }

  const placeholderText = createMemo(() => {
    if (props.showPlaceholder === false) return undefined
    const value = (() => {
      if (store.mode === "shell") {
        if (!shell().length) return undefined
        return `Run a command… "${shell()[store.placeholder % shell().length]}"`
      }
      if (!list().length) return undefined
      return `Ask anything… "${list()[store.placeholder % list().length]}"`
    })()
    // Narrow terminals: fit one line inside the border and padding. Wider prompts vary in width
    // (configurable home width, full-width session), so they keep the full text.
    if (!value || !narrow()) return value
    return Locale.truncate(value, Math.max(1, dimensions().width - 5))
  })

  const spinnerDef = createMemo(() => {
    const agent =
      status().type !== "idle"
        ? (local.agent.list().find((a) => a.name === lastUserMessage()?.agent) ?? local.agent.current())
        : local.agent.current()
    const color = agent ? local.agent.color(agent.name) : theme.border
    return {
      frames: createFrames({
        color,
        style: "blocks",
        inactiveFactor: 0.6,
        // enableFading: false,
        minAlpha: 0.3,
      }),
      color: createColors({
        color,
        style: "blocks",
        inactiveFactor: 0.6,
        // enableFading: false,
        minAlpha: 0.3,
      }),
    }
  })
  const maxHeight = createMemo(() => tuiConfig.prompt?.max_height ?? Math.max(6, Math.floor(dimensions().height / 3)))
  const moveLabelWidth = createMemo(() => Math.max(12, Math.min(44, dimensions().width - 48)))

  // One root element, not a fragment: a replace-mode plugin slot resolves its fallback inside its own
  // memo, so a top-level child toggling (the queue strip) would re-create the whole Prompt.
  return (
    <box width="100%" flexShrink={0}>
      <Autocomplete
        sessionID={props.sessionID}
        inlineSlashMenu={Boolean(props.sessionID)}
        visible={props.visible !== false}
        ref={(r) => {
          setAuto(() => r)
        }}
        anchor={() => anchor}
        input={() => input}
        setPrompt={(cb) => {
          setStore("prompt", produce(cb))
        }}
        setExtmark={(partIndex, extmarkId) => {
          setStore("extmarkToPartIndex", (map: Map<number, number>) => {
            const newMap = new Map(map)
            newMap.set(extmarkId, partIndex)
            return newMap
          })
        }}
        value={store.prompt.input}
        fileStyleId={fileStyleId}
        agentStyleId={agentStyleId}
        promptPartTypeId={() => promptPartTypeId}
      />
      {/* Outside the anchor box, so the autocomplete still opens right above the input. */}
      <Show when={props.visible !== false && props.sessionID}>
        {(sessionID) => (
          <QueueStrip
            entries={queue.snapshot().entries}
            color={highlight()}
            indent={narrow() ? 2 : 3}
            onOpen={() => dialog.replace(() => <DialogQueue sessionID={sessionID()} />)}
          />
        )}
      </Show>
      <Show when={showsNotices()}>
        <PromptNotice indent={narrow() ? 1 : 2} />
      </Show>
      <box ref={(r: BoxRenderable) => (anchor = r)} visible={props.visible !== false} width="100%">
        <box
          width="100%"
          border={["left"]}
          borderColor={borderHighlight()}
          customBorderChars={{
            ...SplitBorder.customBorderChars,
            bottomLeft: "╹",
          }}
        >
          <box
            paddingLeft={narrow() ? 1 : 2}
            paddingRight={narrow() ? 1 : 2}
            paddingTop={1}
            flexShrink={0}
            backgroundColor={theme.backgroundElement}
            flexGrow={1}
            width="100%"
          >
            <textarea
              width="100%"
              placeholder={placeholderText()}
              placeholderColor={theme.textMuted}
              textColor={leader() ? theme.textMuted : theme.text}
              focusedTextColor={leader() ? theme.textMuted : theme.text}
              minHeight={1}
              maxHeight={maxHeight()}
              onContentChange={() => {
                const value = input.plainText
                setStore("prompt", "input", value)
                auto()?.onInput(value)
                syncExtmarksWithPromptParts()
                setCursorVersion((value) => value + 1)
              }}
              onCursorChange={() => setCursorVersion((value) => value + 1)}
              onKeyDown={(e: KeyEvent) => {
                if (props.disabled) {
                  e.preventDefault()
                  return
                }
                if (e.name !== "backspace" || e.ctrl || e.meta || e.option || input.hasSelection()) return
                if (expandPastedChipEndingAt(input.cursorOffset)) e.preventDefault()
              }}
              onSubmit={() => {
                // IME: double-defer so the last composed character (e.g. Korean
                // hangul) is flushed to plainText before we read it for submission.
                // no prompt replay: deliberate submit only, stale guard
                setTimeout(() => {
                  if (!input || input.isDestroyed || renderer.isDestroyed) return
                  setTimeout(() => {
                    if (!input || input.isDestroyed || renderer.isDestroyed) return
                    void submit()
                  }, 0)
                }, 0)
              }}
              onPaste={async (event: PasteEvent) => {
                if (props.disabled) {
                  event.preventDefault()
                  return
                }

                // Normalize line endings at the boundary
                // Windows ConPTY/Terminal often sends CR-only newlines in bracketed paste
                // Replace CRLF first, then any remaining CR
                const normalizedText = decodePasteBytes(event.bytes).replace(/\r\n/g, "\n").replace(/\r/g, "\n")
                const pastedContent = normalizedText.trim()

                // Windows Terminal <1.25 can surface image-only clipboard as an
                // empty bracketed paste. Windows Terminal 1.25+ does not.
                if (!pastedContent) {
                  await pasteFromClipboard(event)
                  return
                }

                // Once we cross an async boundary below, the terminal may perform its
                // default paste unless we suppress it first and handle insertion ourselves.
                event.preventDefault()

                await trackPaste(() => pasteInputText(normalizedText))
              }}
              ref={(r: TextareaRenderable) => {
                input = r
                Object.assign(r, {
                  getClipboardText: (text: string) => expandPastedTextPlaceholders(text, store.prompt.parts),
                })
                // Each targeted keymap layer adds a "destroyed" listener here; the prompt has 11+ by design.
                // The default limit of 10 prints a warning that corrupts the TUI.
                r.setMaxListeners(32)
                setInputTarget(r)
                if (promptPartTypeId === 0) {
                  promptPartTypeId = input.extmarks.registerType("prompt-part")
                }
                props.ref?.(ref)
                setTimeout(() => {
                  // setTimeout is a workaround and needs to be addressed properly
                  // stale renderable protection
                  if (!input || input.isDestroyed || renderer.isDestroyed) return
                  try {
                    input.cursorColor = theme.text
                    if (tuiConfig.cursor) input.cursorStyle = tuiConfig.cursor
                  } catch {}
                }, 0)
              }}
              onMouseDown={(r: MouseEvent) => r.target?.focus()}
              onMouseUp={previewImageChipAt}
              focusedBackgroundColor={theme.backgroundElement}
              cursorColor={props.disabled ? theme.backgroundElement : theme.text}
              cursorStyle={tuiConfig.cursor}
              syntaxStyle={syntax()}
            />
            <box flexDirection="row" flexShrink={0} paddingTop={1} gap={1} justifyContent="space-between">
              <box flexDirection="row" gap={1} flexGrow={1} flexShrink={1} minWidth={0}>
                <Show when={local.agent.current()} fallback={<box height={1} />}>
                  {(agent) => (
                    <>
                      {/* Agent and active command as one token (`Build/review`) so it never wraps; the model truncates first. */}
                      <text flexShrink={0} wrapMode="none" fg={fadeColor(highlight(), agentMetaAlpha())}>
                        {store.mode === "shell" ? "Shell" : local.agent.label(agent().name)}
                        <Show when={store.mode === "normal" && active()}>
                          {(name) => (
                            <span style={{ fg: fadeColor(theme.secondary, agentMetaAlpha()) }}>/{name()}</span>
                          )}
                        </Show>
                      </text>
                      <Show when={store.mode === "normal" && local.permission.mode === "auto" && !narrow()}>
                        <text fg={fadeColor(theme.textMuted, agentMetaAlpha())}>auto</text>
                      </Show>
                      <Show when={store.mode === "normal" && dimensions().width >= 28}>
                        <box flexDirection="row" gap={1} flexGrow={1} flexShrink={1} minWidth={0}>
                          <text fg={fadeColor(theme.textMuted, modelMetaAlpha())}>.</text>
                          <text
                            flexShrink={1}
                            minWidth={0}
                            wrapMode="none"
                            truncate
                            fg={fadeColor(leader() ? theme.textMuted : theme.text, modelMetaAlpha())}
                          >
                            {local.model.parsed().model}
                          </text>
                          <Show when={dimensions().width >= 50}>
                            <text flexShrink={0} fg={fadeColor(theme.textMuted, modelMetaAlpha())}>
                              {currentProviderLabel()}
                            </text>
                          </Show>
                          <Show when={showVariant() && dimensions().width >= 70}>
                            <text fg={fadeColor(theme.textMuted, variantMetaAlpha())}>.</text>
                            <text>
                              <span style={{ fg: fadeColor(theme.warning, variantMetaAlpha()), bold: true }}>
                                {local.model.variant.current()}
                              </span>
                            </text>
                          </Show>
                        </box>
                      </Show>
                    </>
                  )}
                </Show>
              </box>
              <Show when={hasRightContent()}>
                <box flexDirection="row" gap={1} alignItems="center">
                  {props.right}
                </box>
              </Show>
            </box>
          </box>
        </box>
        <box
          height={1}
          border={["left"]}
          borderColor={borderHighlight()}
          customBorderChars={{
            ...EmptyBorder,
            vertical: theme.backgroundElement.a !== 0 ? "╹" : " ",
          }}
        >
          <box
            height={1}
            border={["bottom"]}
            borderColor={theme.backgroundElement}
            customBorderChars={
              theme.backgroundElement.a !== 0
                ? {
                    ...EmptyBorder,
                    horizontal: "▀",
                  }
                : {
                    ...EmptyBorder,
                    horizontal: " ",
                  }
            }
          />
        </box>
        <box width="100%" flexDirection="row" justifyContent="space-between" gap={2}>
          <Switch>
            <Match when={status().type !== "idle"}>
              <box
                flexDirection="row"
                gap={1}
                flexGrow={1}
                justifyContent={status().type === "retry" ? "space-between" : "flex-start"}
              >
                <box flexShrink={0} flexDirection="row" gap={1}>
                  <box marginLeft={1}>
                    <Show when={kv.get("animations_enabled", true)} fallback={<text fg={theme.textMuted}>[⋯]</text>}>
                      <spinner color={spinnerDef().color} frames={spinnerDef().frames} interval={40} />
                    </Show>
                  </box>
                  <box flexDirection="row" gap={1} flexShrink={0}>
                    {(() => {
                      const retry = createMemo(() => {
                        const s = status()
                        if (s.type !== "retry") return
                        return s
                      })
                      const message = createMemo(() => {
                        const r = retry()
                        if (!r) return
                        if (r.message.includes("exceeded your current quota") && r.message.includes("gemini"))
                          return "gemini is way too hot right now"
                        if (r.message.length > 80) return r.message.slice(0, 80) + "..."
                        return r.message
                      })
                      const isTruncated = createMemo(() => {
                        const r = retry()
                        if (!r) return false
                        return r.message.length > 120
                      })
                      const [seconds, setSeconds] = createSignal(0)
                      onMount(() => {
                        const timer = setInterval(() => {
                          const next = retry()?.next
                          if (next) setSeconds(Math.round((next - Date.now()) / 1000))
                        }, 1000)

                        onCleanup(() => {
                          clearInterval(timer)
                        })
                      })
                      const handleMessageClick = () => {
                        const r = retry()
                        if (!r) return
                        if (isTruncated()) {
                          void DialogAlert.show(dialog, "Retry Error", r.message)
                        }
                      }

                      const retryText = () => {
                        const r = retry()
                        if (!r) return ""
                        const baseMessage = message()
                        const truncatedHint = isTruncated() ? " (click to expand)" : ""
                        const duration = formatDuration(seconds())
                        const retryInfo = ` [retrying ${duration ? `in ${duration} ` : ""}attempt #${r.attempt}]`
                        return baseMessage + truncatedHint + retryInfo
                      }

                      return (
                        <Show when={retry()}>
                          <box onMouseUp={handleMessageClick}>
                            <text fg={theme.error}>{retryText()}</text>
                          </box>
                        </Show>
                      )
                    })()}
                  </box>
                </box>
                <text fg={store.interrupt > 0 ? theme.primary : theme.text}>
                  esc{" "}
                  <span style={{ fg: store.interrupt > 0 ? theme.primary : theme.textMuted }}>
                    {store.interrupt > 0 ? "again to interrupt" : "interrupt"}
                  </span>
                  <span style={{ fg: theme.text }}>{interruptSendArmed() ? " · enter " : ""}</span>
                  <span style={{ fg: theme.primary }}>{interruptSendArmed() ? "interrupt & send" : ""}</span>
                </text>
              </box>
            </Match>
            <Match when={busyChildren().length > 0}>
              <box paddingLeft={3} flexGrow={1}>
                <text fg={store.interrupt > 0 ? theme.primary : theme.text}>
                  esc{" "}
                  <span style={{ fg: store.interrupt > 0 ? theme.primary : theme.textMuted }}>
                    {store.interrupt > 0 ? "again to stop subagents" : "stop subagents"}
                  </span>
                </text>
              </box>
            </Match>
            <Match when={workspace.notice()}>
              {(notice) => (
                <box paddingLeft={3}>
                  <text fg={theme.accent}>{notice()}</text>
                </box>
              )}
            </Match>
            <Match when={workspace.label()}>
              {(label) => (
                <box paddingLeft={3} flexDirection="row" gap={1}>
                  <Show when={workspace.creating()}>
                    <Spinner color={theme.accent} />
                  </Show>
                  <text fg={workspace.creating() ? theme.accent : theme.text}>
                    {(() => {
                      const item = label()
                      if (item.type === "new") {
                        if (workspace.creating())
                          return `Creating ${item.workspaceType}${".".repeat(workspace.creatingDots())}`
                        return (
                          <>
                            Workspace <span style={{ fg: theme.textMuted }}>(new {item.workspaceType})</span>
                          </>
                        )
                      }
                      return (
                        <>
                          Workspace <span style={{ fg: theme.textMuted }}>{item.workspaceName}</span>
                        </>
                      )
                    })()}
                  </text>
                </box>
              )}
            </Match>
            <Match when={move.progress()}>
              {(progress) => (
                <box paddingLeft={3}>
                  <Spinner color={theme.accent}>
                    {progress()}
                    <span style={{ fg: theme.textMuted }}>{".".repeat(move.creatingDots())}</span>
                  </Spinner>
                </box>
              )}
            </Match>
            <Match when={move.pendingNew()}>
              <box paddingLeft={3}>
                <text fg={theme.accent}>(new working copy)</text>
              </box>
            </Match>
            <Match when={queueLabel()}>
              {(label) => (
                <box marginLeft={1}>
                  <text fg={theme.accent}>{label()}</text>
                </box>
              )}
            </Match>
            <Match when={resumeAt()}>
              {(fireAt) => (
                <box marginLeft={1}>
                  <text fg={theme.accent}>{`resumes at ${Locale.time(fireAt())}`}</text>
                </box>
              )}
            </Match>
            <Match when={true}>
              {props.hint ?? (
                <Show when={props.sessionID} fallback={<text />}>
                  <box
                    marginLeft={1}
                    flexGrow={1}
                    flexShrink={1}
                    minWidth={0}
                    onSizeChange={function (this: BoxRenderable) {
                      const width = this.width
                      queueMicrotask(() => setLocationWidth(width))
                    }}
                  >
                    {/* Keep the path's tail (project folder) visible when the footer is tight. */}
                    <text
                      fg={locationHovered() ? theme.text : theme.textMuted}
                      wrapMode="none"
                      onMouseOver={() => setLocationHovered(true)}
                      onMouseOut={() => setLocationHovered(false)}
                      onMouseUp={onLocationMouseUp}
                    >
                      {Locale.truncateLeft(location()?.directory ?? paths.cwd, Math.max(1, locationWidth()))}
                    </text>
                  </box>
                </Show>
              )}
            </Match>
          </Switch>
          <Show when={status().type !== "retry"}>
            <box gap={2} flexDirection="row" flexShrink={0}>
              <Show when={editorContextLabelState() !== "none" ? editorFileLabelDisplay() : undefined}>
                {(file) => (
                  <text fg={editorContextLabelState() === "pending" ? theme.secondary : theme.textMuted}>{file()}</text>
                )}
              </Show>
              <Switch>
                <Match when={store.mode === "normal"}>
                  <Switch>
                    <Match when={usage()}>
                      {(item) => (
                        <box flexDirection="row" gap={2}>
                          <text fg={theme.textMuted} wrapMode="none">
                            {[item().context, item().cost].filter(Boolean).join(" . ")}
                          </text>
                          <Show when={subagentUsage()}>
                            {(text) => (
                              <text fg={theme.textMuted} wrapMode="none">
                                {text()}
                              </text>
                            )}
                          </Show>
                        </box>
                      )}
                    </Match>
                    <Match when={!narrow()}>
                      <text fg={theme.text}>
                        {agentShortcut()} <span style={{ fg: theme.textMuted }}>agents</span>
                      </text>
                    </Match>
                  </Switch>
                  <Show when={!narrow()}>
                    <Show when={props.sessionID && scheduleShortcut()}>
                      <text fg={theme.text}>
                        {scheduleShortcut()} <span style={{ fg: theme.textMuted }}>schedule</span>
                      </text>
                    </Show>
                    <Show when={ocPaletteShortcut()}>
                      <text fg={theme.text}>
                        {ocPaletteShortcut()} <span style={{ fg: theme.textMuted }}>oc commands</span>
                      </text>
                    </Show>
                    <text fg={theme.text}>
                      {paletteShortcut()} <span style={{ fg: theme.textMuted }}>commands</span>
                    </text>
                  </Show>
                </Match>
                <Match when={store.mode === "shell"}>
                  <text fg={theme.text}>
                    esc <span style={{ fg: theme.textMuted }}>{narrow() ? "shell" : "exit shell mode"}</span>
                  </text>
                </Match>
              </Switch>
            </box>
          </Show>
        </box>
      </box>
    </box>
  )
}
