---
name: tui-mockup
description: Mock up a planned oc TUI change as a self-contained HTML page and open it for the user before implementing - layout, colors, new panels, dialogs, sidebar rows, theme values. Use when the user asks to see, preview, compare, or play with visual options. When planning a visible TUI change on your own initiative, offer a mockup through the question tool first and build it only if the user agrees.
---

# oc TUI mockups

A browser page that looks like the oc TUI, shows the options side by side, and lets the user tune
continuous values (colors, widths) and copy the result. The user picks before anyone writes TUI code.

## When

- The user asked for a mockup, preview, or to see options: build it, no question needed.
- Otherwise, for a visible TUI change with a real design choice (during `/spit`, `/think`,
  planning): ask first with the question tool (`mcp__opencode_proxy__question` in Claude Code,
  `question` in oc). One question, header `Mockup`, naming what it would show, options:
  - `Build mockup` - HTML page with the current state and the proposals side by side.
  - `Describe in text` - list the variants in chat; no page.

  Put it in the same question call as any other open planning question. On `Describe in text` or
  no answer, continue in text and do not offer again for the same change. Never build first and
  ask afterward.
- Not for logic, data, keybindings, or one-word copy changes.

## Build it

1. Ground it in the real code. Read the `.tsx` being changed and the active theme JSON
   (`src/packages/tui/src/theme/assets/drac.json` in the oc repo unless the user runs another
   theme; resolve `defs` references to hex). Use the real strings, glyphs, row order, and theme role
   names. No colors outside the theme or the `base/theme` skill tokens.
2. Copy `template.html` (this folder) to
   `~/.config/opencode/mockups/<planName>.html`. One self-contained file: inline
   CSS and JS, no network, no dependencies. Link it from the plan `.md` (`../mockups/<planName>.html`
   from a plan in `~/.config/opencode/plans`).
3. Edit the template per its header comment:
   - `THEME`: resolved theme values, keyed by theme role name.
   - `#mockContent`: mirror the real component. Delete pieces the change does not touch.
   - `VARIANTS`: first entry = current state, then 1-3 proposals. Recommend one in the chat.
   - `CONTROLS` / `<aside id="controls">`: only for continuous values. Delete the aside otherwise.
   - `snippet()`: print values in the exact target format (theme JSON roles or defs, TSX props).
   - `STORE_KEY`: unique per mockup.
4. Fidelity: Consolas, sizes in `ch` and lines so one cell = one character, colors only through the
   theme-role CSS vars. Page chrome around the mock follows `base/theme`.

## Self-check before showing

Windows (pwsh, headless Edge):

```powershell
$file = "$HOME/.config/opencode/mockups/<planName>.html"
node -e "const h=require('fs').readFileSync(process.argv[1],'utf8');new Function(h.match(/<script>([\s\S]*)<\/script>/)[1])" $file
if ($LASTEXITCODE -ne 0) { throw "script parse failed" }
$png = [System.IO.Path]::ChangeExtension($file, '.png')
& "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe" --headless=new --disable-gpu `
  --window-size=1600,1000 --screenshot="$png" ([System.Uri]$file).AbsoluteUri 2>&1 | Out-Null
if (-not (Test-Path -LiteralPath $png)) { throw "no screenshot" }
```

macOS (zsh, headless Firefox; no Edge or Chrome there; a temp profile avoids the running Firefox):

```sh
f="$HOME/.config/opencode/mockups/<planName>.html"
node -e "const h=require('fs').readFileSync(process.argv[1],'utf8');new Function(h.match(/<script>([\s\S]*)<\/script>/)[1])" "$f" || exit 1
p=$(mktemp -d); rm -f "${f%.html}.png"
/Applications/Firefox.app/Contents/MacOS/firefox --headless --no-remote --profile "$p" \
  --window-size=1600,1000 --screenshot "${f%.html}.png" "file://$f" >/dev/null 2>&1
rm -rf "$p"; [ -f "${f%.html}.png" ] || { echo "no screenshot"; exit 1; }
```

Read the PNG and fix overlaps, clipping, or wrong colors before the user sees the page. Do not claim
it renders unless this ran.

Read every visible string in the mock. Delete any that is not a label, a value, or a state: captions
beside headings, usage hints, empty-state instructions, text repeating what a control shows. Put
explanation in a `title` tooltip. This applies to the mock only; the variant blurbs are page chrome.

## Show it

- Open it with the path written out, one argument, no variables:
  `Start-Process -LiteralPath "$HOME/.config/opencode/mockups/<planName>.html"` on Windows,
  `open "$HOME/.config/opencode/mockups/<planName>.html"` on macOS. Modes like `/spit` allow only
  this exact form. Then give the user the path and a few lines: what each option is and which one
  you recommend.
- Say once that a browser only approximates WezTerm (font, cell size, color rendering).
- After the user picks, write the chosen values into the plan. The mockup stays next to the plan as
  its visual reference. Implementation follows the normal rules (no code edits during `/spit`).
