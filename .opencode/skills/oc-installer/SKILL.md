---
name: oc-installer
description: Change the oc Windows setup exe (Inno Setup `.installer/oc.installer.iss`) - install location, PATH, the `occ.exe` hard link, Start menu/desktop oc shortcuts, shutdown before install, compression, which files ship - or build the installer and the VM test package. For dependency rows, the ocSetup "oc dependencies" window, or `oc oc deps`, use oc-companion.
---

# oc setup exe (Inno Setup)

Repo: `C:\Users\Foster\Documents\GitHub\oc` (paths below are relative to it). Dependency rows, the
ocSetup companion window, and the `oc oc deps` engine: see the `oc-companion` skill. The setup only
ships `ocSetup.exe` and runs it postinstall; it has no dependency logic of its own.

| Part | Files | Owns |
|---|---|---|
| Setup exe (Inno Setup 6.7+) | `.installer/oc.installer.iss`, built by `.scripts/buildInstaller.ps1` | Per-user install to `%LOCALAPPDATA%\Programs\oc`, `occ.exe` hard link, HKCU PATH, oc + "oc dependencies" shortcuts, `oc --shutdown-all` before install/uninstall, runs `ocSetup.exe` postinstall |
| Companion payload | `.installer\publish` from `.scripts\buildCompanion.ps1 -Publish` (called by `buildInstaller.ps1`) | Self-contained single-file `ocSetup.exe` + WPF `*_cor3.dll` |

History and decisions: `docs/buildNotes/buildNotes.md` (search "installer", "ocSetup") and plan
`~/.config/opencode/plans/ocWindowsInstaller.md`. FORK.md row: "Windows setup exe and dependency window".

## Common changes

- **Setup behavior**: `[Code]` section in `oc.installer.iss` (PATH add/remove, hard link via `CreateHardLinkW`, shutdown). Use `CopyFile`, not `FileCopy` (6.7 rename).
- **Payload and size**: one setup only. ocSetup is published self-contained single-file (no .NET prerequisite) without inner compression or native self-extract; the `.iss` ships the whole cleaned `publish` folder. `[Setup]` uses solid LZMA2 with a 256 MB dictionary so `opencode.exe` compresses against `oc.exe` (keep them adjacent in `[Files]`).
- **Shortcuts**: the setup creates oc's Start menu/desktop shortcuts pointing at `oc.exe`; ocSetup later retargets them to WezTerm (see `oc-companion`). Keep target and name stable or update `helpers/OcLauncher.cs` with them.
- **Wizard images**: generated once from `src/.res/icon256.png` with ImageMagick into the gitignored `.installer\images`.
- **oc.exe icon**: `compile.windows.icon` in `src/packages/opencode/script/build.ts` (`src/.res/icon.ico`).

## Build and verify

- Agents build only when the user asks (AGENTS.md). Order: `.scripts\build.ps1 -Release` (oc.exe must include engine changes), then `.scripts\buildInstaller.ps1` (Inno 6.7+ guard, `buildCompanion.ps1 -Publish`, ISCC). Run long builds in the background from the repo root.
- Companion-only changes do not need this: iterate with `.runCompanion.ps1` (see `oc-companion`).
- VM test package: copy `.installer\Output\*.exe` + a `TESTING.md` checklist (SHA256, what changed, steps, what to bring back) to `D:\VirtualBox VMs\Shared Folder\ocInstallerTest` (the VM sees it as `Z:\Shared Folder\ocInstallerTest`). Check it is a folder first (`Test-Path -PathType Container`). The user copies files elsewhere inside the VM before running; a copy lock is usually transient, retry.
- Logs on VM runs go to the desktop (user preference: no digging in %TEMP%): any temp debug logging added for a VM test must write to or copy onto `Desktop`. None is in place now (removed after VM run 7). Past pattern: `SetupLogging=yes` + a `DeinitializeSetup` that copies `{log}` to `Desktop\ocSetup-install.log`. TESTING.md: "bring back the `ocSetup-*.log` files from the desktop into `ocInstallerTest\logs`".
- After changes: version bump + `docs/buildNotes/buildNotes.md` entry per the repo AGENTS.md.

## Open items

- Unverified on VM: cancelled UAC prompt, upgrade over running oc, uninstall removes retargeted shortcuts and the PATH entry.
