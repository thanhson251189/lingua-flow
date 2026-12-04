# Craft Anything tools

Exposes the local **Craft Anything** engine (a Rust reverse-engineering and rebuild engine) as MCP tools on `mcp__craft-anything__*`, so this harness can inspect a target and start rebuild projects the same way the Craft Anything desktop app does.

## What it adds

A single stdio MCP server, started as:

```
D:\Tools\CraftAnything\craft-anything-0.6.1-windows-x64-portable\craft-anything-cli.exe mcp
```

The server publishes its own tool set (30 tools at install time, including setup, evidence, project and rebuild tools). Tool names are namespaced, for example `mcp__craft-anything__settings_show` or `mcp__craft-anything__rebuild_start`.

## Use

- Ask for inspection of a website, desktop app, phone app, game or file; the tools return evidence records with confidence, coverage and stated limitations.
- Start a rebuild (`rebuild_start`) and follow it with `rebuild_status`, `rebuild_activity_show` and `project_show`.
- Settings such as mode, projects folder and AI backends come from the Craft Anything install's own configuration, not from this patch.

## Requirements and limits

- The install path above must exist. Moving or uninstalling Craft Anything breaks the server until this entry is updated.
- Calls time out after 300 s; long builds run on the Craft Anything side and are polled, not kept open.
- Plugin activation fails loudly (`failOnStartupError`) if the server cannot start, instead of silently offering no tools.
- The engine's own rules still apply: Clean room refuses to read a target's code or files, Deep mode uses them, and rebuilds require a signed-in coding agent such as Claude Code.
- This bundle changes nothing in Craft Anything itself; it only registers the existing CLI as an MCP server for this profile.
