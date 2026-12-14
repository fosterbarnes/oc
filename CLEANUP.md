# oc is mid-cleanup (paused 2026-12-13)

Read this before working on oc.

oc grew about 120 features over 420 versions, many without the owner's review. A cleanup is under way: keep the features that work and matter, cut the rest, and slim the project's process. It is paused until the owner picks it up again.

## State

- Branch `oc-cleanse` (5 commits, not merged into `main`, not pushed) holds the first cleanup pass: bug fixes in the command and Claude Code paths, prompt text written for one person's setup removed, dead code removed, upstream OpenCode 1.19.6 ported, the Claude Agent provider re-synced. Details: `docs/dev/cleanse/report.md`.
- The wiki is marked out of date. The wiki page edits that go with this branch are saved as `docs/dev/cleanse/wikiEdits.patch` (apply it in the wiki clone with `git apply` if the branch is merged; the wiki is due for a rewrite anyway).

## Branches

| Repo | Branch | What it is |
| --- | --- | --- |
| oc | `main` | The last state the owner pushed (v0.2.422). |
| oc | `oc-cleanse` | `main` plus the cleanup pass (this file, `docs/dev/cleanse/`). The only work branch. |
| oc.wiki | `master` | Published wiki plus one unpushed commit: the "out of date" banner. |

There is no `upstream` remote in this repo. Upstream OpenCode is read from the separate clone in `UPSTREAM/opencode` (gitignored).

## Do not treat these as authority

`AGENTS.md`, `FORK.md`, `SCRIPTS.md`, `UPSTREAM-SYNC.md`, `docs/buildNotes/` and `docs/dev/` grew without review, and agents following them closely is part of the problem (sessions chasing process instead of the task). Read them as possibly-wrong reference. The small `AGENTS.md` files inside `src/packages/*` are upstream code-style notes and are fine.

Basics that do hold: code lives in `src/`; build with `.scripts\build.ps1`; agents never run `.scripts\install.ps1` or `.install.ps1` and never stop a running oc; never ship an `opencode.exe` built with Bun 1.4.0; no personal names, paths or models in shipped code or prompts.

## Decisions so far

Keep: the TUI and its look; Claude Code, OpenAI/Codex and native agents in one TUI; the Claude account pool (logins, failover, API-credit rollover, warm-ups, auto-resume); revive and the background server; the sidebar and usage meters; the third-party updaters.

| Item | Decision |
| --- | --- |
| Merge `oc-cleanse` | yes (not done yet) |
| OpenCode deals | cut |
| Jev tools and skill hint | cut (to confirm) |
| Crow integration | cut (to confirm) |
| Active commands, `mode_switch`, command steps and permissions | cut: commands should apply to their own turn only; agent modes cover the rest |
| Claude Agent vs Claude Code | undecided: the account pool only works with Claude Code; Claude Agent is maintained upstream |
| cua computer-use tools | cut |
| Every other feature outside the keep list | decide one at a time; many will be kept |
| Claude Code keeps its first appended instructions for the whole conversation | fix |
| httpapi `effect` check fails `GET /agent/sub` (older than the cleanup) | fix |

Nothing above has been removed yet. The owner keeps the working plan outside the repo.
