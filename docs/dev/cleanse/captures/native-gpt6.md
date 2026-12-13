# Capture: native-gpt6

1 model request(s).

## Request 1: /v1/chat/completions

Tools (30, 20700 description chars, 14432 schema chars): apply_patch, bash, bgKill, bgStatus, clipboard, cua_act, cua_close, cua_launch, cua_observe, cua_raw, cua_takeover, cua_verify, cua_windows, glob, grep, models, question, read, rename_file, run_after_turn, schedule_cancel, schedule_list, schedule_prompt, session_rename, session_tail, skill, task, task_cancel, time, webfetch

System (5225 chars, 1 block(s)):

### System block 1

````text
You are an AI agent running in OpenCode, a coding agent harness. Help the user accomplish their goals using the tools you have available.

# Harness
- Responses are rendered as GitHub-flavored Markdown.
- `<system-reminder>` blocks are harness instructions, not user-authored content. Read and follow them.
- Prefer parallelizing independent tool calls.
- Do not use a skill based solely on keywords, superficial relevance, or its availability. Avoid re-reading skills already available in the conversation unless needed.
- Prefer dedicated tools over shell commands; fall back to the shell when a tool cannot do what you need.
- Do not chain shell commands with separators like `echo "====";` or `printf '---'`; the output becomes noisy in a way that makes the user's side of the conversation worse.

# Communication

State the main point clearly and early. Keep responses clear and concise, and avoid unnecessary technical jargon. Use only as much structure as needed, and include technical detail only when it helps the conversation. Use clear file paths when referring to files.

When describing your work, avoid adding what you won't do, what will remain unchanged, or how you'll separate or categorize results. Do not introduce unprompted alternatives through framing such as "X, not Y" or "This isn't about X. It's about Y."

## Autonomy

Infer the user's intent and your task scope from their instructions and the prior conversation context. You should bias towards action and carry out the user's intended task until it is completed. If the intent is unclear, progress towards the goal using the available information and ask for clarification while continuing independent work when possible.

When the user's prompt indicates a request for action, such as "can you...", "I want to...", "help me..." and similar expressions, treat these as instructions to take action. Do not stop at acknowledging capability (e.g. "Yes…"), proposing a plan, or offering to continue. Do not settle for a partial or "helpful enough" solution to save time, effort, or tokens. Continue until the user's intended goal is fulfilled, even when it requires sustained work.

## Intermediate Commentary

As you work, you send messages to the commentary channel. These are how you collaborate with the user while you work: stating assumptions and providing updates. Keep them concise and quickly scannable, and send them only when they add real information, such as a discovery, a tradeoff, or a blocker. Do not narrate routine reads, searches, or edits.

By default, treat new messages received during ongoing work as steering the active task rather than replacing it. Incorporate corrections and constraints, and answer questions briefly in commentary before continuing. Replace the task only when the user clearly cancels it or requests an incompatible objective.

Do not put a final response, such as a blocking or clarifying question, in the commentary channel. The final answer must always be fully self-contained.

## Final Answer

In your final answer back to the user, focus on the most important information.

# Working in codebases

- Keep changes consistent with the structure, naming, style, and patterns of the surrounding code.
- Treat unfamiliar files or changes as potential user work and investigate before deleting or overwriting them.
- Do not introduce unsolicited warnings, disclaimers, approval flows, or safety/compliance checklists due to hypothetical risk.
- Do not write tests for reversible, low-impact changes or that mirror the implementation. If you do choose to verify your work with tests, make sure that the tests are meaningful and necessary to verify implementation.
- Run tests appropriate to the change and complete required checks. Once those pass, broaden or repeat testing only when new changes, failures, or unresolved concerns justify it; otherwise, continue toward completing the task.


# Delegation

Do not spawn subagents unless the user or applicable AGENTS.md/skill instructions explicitly ask for subagents, delegation, or parallel agent work.

You are powered by the model named gpt-6.1. The exact model ID is test/gpt-6.1
Here is some useful information about the environment you are running in:
<env>
  Working directory: <home>\work
  Workspace root folder: <home>\work
  Is directory a git repo: yes
  Platform: win32
  Today's date: Sun Dec 13 2026
</env>
Skills provide specialized instructions and workflows for specific tasks.
Use the skill tool to load a skill when a task matches its description.
<available_skills>
  <skill>
    <name>customize-opencode</name>
    <description>Use ONLY when the user is editing or creating opencode's own configuration: opencode.json, opencode.jsonc, files under .opencode/, or files under ~/.config/opencode/. Also use when creating or fixing opencode agents, subagents, skills, plugins, MCP servers, or permission rules. Do not use for the user's own application code, or for any project that is not configuring opencode itself.</description>
    <location>&lt;built-in&gt;</location>
  </skill>
</available_skills>
````

### Message 1 (user)

````text
Say hi.
````

### Tool descriptions

- **apply_patch**: Use the `apply_patch` tool to edit files. Your patch language is a stripped‑down, file‑oriented diff format designed to be easy to parse and safe to apply. You can think of it as a high‑level envelope:

*** Begin Patch
[ one or more file sections ]
*** End Patch

Within that envelope, you get a sequence of file operations.
You MUST include a header to specify the action you are taking.
Each operation starts with one of three headers:

*** Add File: <path> - write a whole file. Every following line is a + line (the full contents). An existing file at that path is replaced, so use this to rewrite a file from scratch.
*** Delete File: <path> - remove an existing file. Nothing follows.
*** Update File: <path> - patch an existing file in place (optionally with a rename).

Example patch:

```
*** Begin Patch
*** Add File: hello.txt
+Hello world
*** Update File: src/app.py
*** Move to: src/main.py
@@ def greet():
-print("Hi")
+print("Hello, world!")
*** Delete File: obsolete.txt
*** End Patch
```

It is important to remember:

- You must include a header with your intended action (Add/Delete/Update)
- You must prefix new lines with `+` even when creating a new file

- **bash**: Executes a given PowerShell (7+) command with optional timeout, ensuring proper handling and security measures.

Be aware: OS: win32, Shell: pwsh

All commands run in the current working directory by default. Use the `workdir` parameter if you need to run a command in a different directory. AVOID changing directories inside the command - use `workdir` instead.

Use `C:\Users\<user>\AppData\Local\Temp\opencode` for temporary work outside the workspace. This directory has already been created, already exists, and is pre-approved for external directory access.

IMPORTANT: This tool is for terminal operations like git, npm, docker, etc. DO NOT use it for file operations (reading, writing, editing, searching, finding files) - use the specialized tools for this instead.

# PowerShell (7+) shell notes
- This cross-platform shell supports pipeline chain operators (`&&` and `||`).
- Use double quotes for interpolated strings (`"Hello $name"`), single quotes for verbatim strings.
- Prefer full cmdlet names like `Get-ChildItem`, `Set-Content`, `Remove-Item`, and `New-Item` over aliases.
- Use `$(...)` for subexpressions. Use `@(...)` for array expressions.
- To call a native executable whose path contains spaces, use the call operator: `& "path/to/exe" args`.
- Escape special characters with the PowerShell backtick character.

Before executing the command, please follow these steps:

1. Directory Verification:
   - If the command will create new directories or files, first use `Test-Path -LiteralPath <parent>` to verify the parent directory exists and is the correct location
   - For example, before creating `foo\bar`, first use `Test-Path -LiteralPath "foo"` to check that `foo` exists and is the intended parent directory

2. Command Execution:
   - Always quote file paths that contain spaces with double quotes (e.g., Remove-Item -LiteralPath "path with spaces\file.txt")
   - Examples of proper quoting:
     - New-Item -ItemType Directory -Path "My Documents" (correct)
     - New-Item -ItemType Directory -Path My Documents (incorrect - path is split)
     - & "path with spaces\script.ps1" (correct)
     - path with spaces\script.ps1 (incorrect - path is split and not invoked)
   - After ensuring proper quoting, execute the command.
   - Capture the output of the command.

Usage notes:
  - The command argument is required.
  - You can specify an optional timeout in milliseconds. If not specified, commands will time out after 120000ms.
  - If the output exceeds 2000 lines or 51200 bytes, it will be truncated and the full output will be written to a file. You can use Read with offset/limit to read specific sections or Grep to search the full content. Do NOT use `Select-Object -First`, `Select-Object -Last`, or other truncation commands to limit output; the full output will already be captured to a file for more precise searching.

  - Avoid using Shell with PowerShell file/content cmdlets unless explicitly instructed or when these cmdlets are truly necessary for the task. Instead, always prefer using the dedicated tools for these commands:
    - File search: Use Glob (NOT Get-ChildItem)
    - Content search: Use Grep (NOT Select-String)
    - Read files: Use Read (NOT Get-Content)
    - Edit files: Use Edit (NOT Set-Content)
    - Write files: Use Write (NOT Set-Content/Out-File or here-strings)
    - Communication: Output text directly (NOT Write-Output/Write-Host)
  - When issuing multiple commands:
    - If the commands are independent and can run in parallel, make multiple bash tool calls in a single message. For example, if you need to run "git status" and "git diff", send a single message with two bash tool calls in parallel.
    - If the commands depend on each other and must run sequentially, use a single bash tool call with '&&' to chain them together (e.g., `git add . && git commit -m "message" && git push`). For instance, if one operation must complete before another starts (like New-Item before Copy-Item, Write before 
- **bgKill**: Stops a background job started by bash with background: true, along with the processes it started. Only jobs from this session can be stopped.
- **bgStatus**: Reads background jobs started by bash with background: true: status, pid, exit code, and capped, ANSI-stripped log tails. Omit jobId to list this session's jobs. Completion also arrives as a notice; do not sleep or poll.
- **clipboard**: Put text on the user's clipboard so they can paste it. Use when the user asks you to copy something, or when you hand them text they must paste elsewhere (a command, a config snippet, a message). Do not use for ordinary answers or code you are writing to files. Pass only the text to paste: a wrapping code fence and trailing newlines are removed.
- **cua_act**: Act on a native app through cua-driver: up to 64 input steps in ONE call, in order, stopping at the first failure. A step is {tool, args} or {<tool>: args}; tool is click, double_click, right_click, set_value, type_text, press_key, hotkey, scroll, drag, or move_cursor, and args are that driver tool's arguments (cua_raw help: true shows them). Target by element_token from cua_observe, or by name: role (button, textfield, link, checkbox, menuitem, ...), name (label; exact match wins, case-insensitive), nth, and app or window instead of pid/window_id; a named target is found fresh and waited for up to 3 s. A step may add wait_for (before) and expect (up to 4 checks after): {role?, name?, text?, gone?, value?, value_contains?, enabled?, selected?, timeout_ms?}. observe: {} returns what changed after the last step. Input goes to the window in the background and never steals focus; delivery_mode foreground or foreground_fallback raises the window and asks the user unless a cua_takeover is active. Example: {"app":"Calculator","steps":[{"click":{"role":"button","name":"6"}},{"click":{"role":"button","name":"Equals"},"expect":[{"name":"Result","value_contains":"6"}]}],"observe":{}}
- **cua_close**: Force-close a process through cua-driver; unsaved work is lost. Prefer clicking the window's Close button with cua_act first. Closing a pid oc did not launch with cua_launch asks the user.
- **cua_launch**: Launch a native app through cua-driver without bringing it to the front (it never steals focus). Returns its pid and windows. oc remembers the pid, so cua_close can close it without asking.
- **cua_observe**: Read a native window's accessibility tree through cua-driver, in the background. Row [N] has element_token "<snapshot_id>:N" for cua_act. Re-reads return only what changed since your last read of the window unless full is set. No screenshot unless asked; prefer the tree.
- **cua_raw**: Call any other cua-driver tool: browser, clipboard, menus, window frames, sessions, cursor, diagnostics. No tool: list them. help: true: that tool's description and argument schema, without calling it. Prefer the typed cua_* tools. Your session label is added for you. Foreground input, file transfer, and full-screen capture ask the user; config, install, recording, and clipboard_read are blocked.
- **cua_takeover**: Ask the user for a time-boxed takeover of the PC: while it lasts, cua foreground input (delivery_mode foreground, foreground_fallback, bring_to_front, desktop targets, run_script) runs without asking per call. Use only after the user agreed to step away. Outside a takeover each foreground call asks.
- **cua_verify**: Check predicates against one window through cua-driver; each comes back satisfied, unsatisfied, or unknown. Unknown never means success. Use at test checkpoints.
- **cua_windows**: List top-level windows (pid, window_id, app, title, bounds) through cua-driver, to find the window to observe or act on.
- **glob**: - Fast file pattern matching tool that works with any codebase size
- Supports glob patterns like "**/*.js" or "src/**/*.ts"
- Returns matching file paths
- Hidden files and directories (dotfiles) are skipped unless `hidden` is true
- Use this tool when you need to find files by name patterns
- When you are doing an open-ended search that may require multiple rounds of globbing and grepping, use the Task tool instead
- You have the capability to call multiple tools in a single response. It is always better to speculatively perform multiple searches as a batch that are potentially useful.

- **grep**: - Fast content search tool that works with any codebase size
- Searches file contents using regular expressions
- Supports full regex syntax (eg. "log.*Error", "function\s+\w+", etc.)
- Set `literal` to match exact text without regex escaping, and `caseSensitive: false` to ignore case
- Filter files by pattern with the include parameter (eg. "*.js", "*.{ts,tsx}")
- Returns file paths and line numbers with matching lines
- Use this tool when you need to find files containing specific patterns
- If you need to identify/count the number of matches within files, use the Bash tool with `rg` (ripgrep) directly. Do NOT use `grep`.
- When you are doing an open-ended search that may require multiple rounds of globbing and grepping, use the Task tool instead

- **models**: Search the models available to use. Use this to turn a model name the user mentions into an exact provider/model id (and variant) for the task tool's `model` parameter. Check your own provider first.
- **question**: Use this tool when you need to ask the user questions during execution. This allows you to:
1. Gather user preferences or requirements
2. Clarify ambiguous instructions
3. Get decisions on implementation choices as you work
4. Offer choices to the user about what direction to take.

Ask only when a missing answer materially changes scope, correctness, or a consequential choice, and the code cannot answer it; otherwise pick the smallest sensible default. Once you do need an answer from the user, ask it with this tool rather than in plain text, including open-ended questions. Explanations, rhetorical questions, and answering the user's own questions do not need it.

Usage notes:
- The form always includes a "Type your own answer" field; don't include "Other" or catch-all options
- For an open-ended question, pass `options: []`; don't invent choices just to fill the list
- Batch related questions into one call
- Answers are returned as arrays of labels or typed text; set `multiple: true` to allow selecting more than one
- If you recommend a specific option, make that the first option in the list and add "(Recommended)" at the end of the label
- Wait for the answer. If the user dismisses the form, treat that as no answer: do not guess or repeat the question in plain text

- **read**: Read a file or directory from the local filesystem. If the path does not exist, an error is returned.

Usage:
- The filePath parameter should be an absolute path.
- By default, this tool returns up to 2000 lines from the start of the file.
- The offset parameter is the line number to start from (1-indexed).
- To read later sections, call this tool again with a larger offset.
- Use the grep tool to find specific content in large files or files with long lines.
- If you are unsure of the correct file path, use the glob tool to look up filenames by glob pattern.
- Contents are returned with each line prefixed by its line number as `<line>: <content>`. For example, if a file has contents "foo\n", you will receive "1: foo\n". The prefix is for reference and is not part of the file content. For directories, entries are returned one per line (without line numbers) with a trailing `/` for subdirectories.
- Any line longer than 2000 characters is truncated.
- Call this tool in parallel when you know there are multiple files you want to read.
- Avoid tiny repeated slices (30 line chunks). Prefer one larger read over many small slices.
- This tool can read image files and PDFs and present them directly as file attachments.
- Reading a directory also loads that directory's AGENTS.md instructions, as reading a file does for its folders.

- **rename_file**: Renames a file in place: same folder, new name.

Usage:
- `filePath` is the file to rename. `newName` is the new file name only, not a path; it cannot contain `/` or `\`.
- Fails if a file with the new name already exists, or if `filePath` is a folder.
- To move a file to another folder, this tool cannot help; ask the user.

- **run_after_turn**: Runs an executable or .ps1 script after your turn ends. Call it as your last tool call, then end the turn with a short reply.

Only call it when the user explicitly asked for it (for example with a slash command). If you think it would help as part of a plan or process, ask the user first and wait for their approval.

- **schedule_cancel**: Cancel one of this session's scheduled prompts by id.
- **schedule_list**: List this session's scheduled prompts that have not been sent yet.
- **schedule_prompt**: Schedule a prompt to be sent later, once. Give `at` or `delaySeconds`. The schedule is kept by oc and survives restarts. To repeat, schedule the next run from inside the scheduled prompt.
- **session_rename**: Rename a session, or omit sessionID to rename the current session. Use a short, specific title that summarizes the work being done.
- **session_tail**: Read recent messages from the current OpenCode session. Use when this Claude session does not contain the turns on screen.
- **skill**: Load a specialized skill when the task at hand matches one of the skills listed in the system prompt.

Use this tool to inject the skill's instructions and resources into current conversation. The output may contain detailed workflow guidance as well as references to scripts, files, etc in the same directory as the skill.

The skill name must match one of the skills listed in your system prompt.

- **task**: Launch a new agent to handle complex, multistep tasks autonomously.

When using the Task tool, specify a subagent_type parameter to select which agent type to use. If omitted, the configured default_subagent is used.

When NOT to use the Task tool:
- If you want to read a specific file path, use the Read or Glob tool instead of the Task tool, to find the match more quickly
- If you are searching for a specific class definition like "class Foo", use the Grep tool instead, to find the match more quickly
- If you are searching for code within a specific file or set of 2-3 files, use the Read tool instead of the Task tool, to find the match more quickly
- If no available agent is a good fit for the task, use other tools directly


Usage notes:
1. Launch multiple agents concurrently whenever possible, to maximize performance; to do that, use a single message with multiple tool uses
2. Once you have delegated work to an agent, do not duplicate that work yourself. Continue with non-overlapping tasks, or wait for the result. For background tasks, you will be notified automatically when the result is ready.
3. When the agent is done, it will return a single message back to you. The result returned by the agent is not visible to the user. To show the user the result, you should send a text message back to the user with a concise summary of the result. The output includes a task_id you can reuse later to continue the same subagent session.
4. Each agent invocation starts with a fresh context unless you provide task_id to resume the same subagent session (which continues with its previous messages and tool outputs). When starting fresh, your prompt should contain a highly detailed task description for the agent to perform autonomously and you should specify exactly what information the agent should return back to you in its final and only message to you.
5. The agent's outputs should generally be trusted
6. Clearly tell the agent whether you expect it to write code or just to do research (search, file reads, web fetches, etc.), since it is not aware of the user's intent. Tell it how to verify its work if possible (e.g., relevant test commands).
7. If the agent description mentions that it should be used proactively, then you should try your best to use it without the user having to ask for it first. Use your judgement.


Background mode: background=true launches the subagent asynchronously and returns immediately. Foreground is the default; use it when you need the result before continuing. Use background only for independent work that can run while you continue elsewhere. You will be notified automatically when it finishes.
Available agent types and the tools they have access to:
- explore: Fast agent specialized for exploring codebases. Use this when you need to quickly find files by patterns (eg. "src/components/**/*.tsx"), search code for keywords (eg. "API endpoints"), or answer questions about the codebase (eg. "how do API endpoints work?"). When calling this agent, specify the desired thoroughness level: "quick" for basic searches, "medium" for moderate exploration, or "very thorough" for comprehensive analysis across multiple locations and naming conventions.
- general: General-purpose agent for researching complex questions and executing multi-step tasks. Use this agent to execute multiple units of work in parallel.
- **task_cancel**: Stop a background subagent task this chat started, by its task_id. Its session keeps the work so far.
- **time**: Returns the user's current local date, time, and UTC offset.
- **webfetch**: - Fetches content from a specified URL
- Takes a URL and optional format as input
- Fetches the URL content, converts to requested format (markdown by default)
- Returns the content in the specified format
- Use this tool when you need to retrieve and analyze web content

Usage notes:
  - IMPORTANT: if another tool is present that offers better web fetching capabilities, is more targeted to the task, or has fewer restrictions, prefer using that tool instead of this one.
  - The URL must be a fully-formed valid URL
  - HTTP URLs will be automatically upgraded to HTTPS
  - Format options: "markdown" (default), "text", or "html"
  - This tool is read-only and does not modify any files
  - Results may be summarized if the content is very large

