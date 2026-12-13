# Proposed changes to the owner's own config

Nothing here was applied. These are changes to `~/.config/opencode` and the harness repo that the cleanse run found while telling oc bugs apart from config effects. Each one gives the exact new wording.

## 1. `ponytail` plugin adds its ruleset to every system prompt

`~/.config/opencode/opencode.jsonc` loads `@dietrichgebert/ponytail` (v4.10.0). Its `experimental.chat.system.transform` hook appends the "ponytail" ruleset ("Lazy senior dev mode for AI agents") to the system prompt of every request, in every session, subagents included, at the mode in `~/.config/opencode/.ponytail-active` (currently `full`). For Claude Code chats oc passes plugin system text through as "## oc instructions", so it reaches Claude too. This is the likely source of agent behavior that does not come from oc or the harness rules (the `ponytail:` comments seen in recent oc build notes come from it).

Proposed: if this is not wanted everywhere, turn it off without uninstalling:

```text
~/.config/opencode/.ponytail-active
off
```

or remove `"@dietrichgebert/ponytail"` from the `plugin` list.

## 2. `opencode-planner` re-creates the `plan` agent and rewrites subagents

`opencode-planner@latest` runs a `config` hook that sets `cfg.agent.plan = mode(cfg.agent.plan)` (a full read-only planner agent with its own prompt) and changes `agent.general` and `agent.explore` permissions. The owner's config disables `plan` (`"plan": { "disable": true }`); the plugin's `mode()` keeps the existing keys, so whether `plan` stays disabled depends on the plugin's merge order. It also injects a "Planner mode is active" `<system-reminder>` into every message of a session on that agent. Pinned `@latest` means its behavior can change without notice.

Proposed: if the planner is not used, remove `"opencode-planner@latest"` from `plugin`. If it is used, pin a version:

```jsonc
"opencode-planner@0.6.0",
```

## 3. `opencode-command-inject` adds slash commands at startup

`opencode-command-inject@1.3.1` turns Makefile targets, `package.json` scripts, and local skills into slash commands in every project. These sit next to oc's own commands in the slash menu and in `mode_switch` targets only if they set `suggest: true` (they do not), so no behavior risk was found; listed for awareness.

## 4. Title model after the rename-agent fix

oc's hidden `rename` agent no longer pins `opencode/muse-spark-1.3-contributor-free` (cleanse fix A10/A11). To keep naming on a free Zen model, add to `opencode.jsonc` `agent`:

```jsonc
"rename": { "model": "opencode/muse-spark-1.3-contributor-free", "variant": "low" },
```
