# Doaorel command-center foundation

## Repository assessment (2026-09-27)

The root is the independent website and Cloudflare counter service. `desktop/`
is a self-contained React 19 / TypeScript / Vite application with Tauri 2, Rust,
and SQLite. This milestone changes only the desktop package.

- `useWorkspace.ts` holds React state, navigation history, selections, and async
  orchestration. Navigation is state-based, not a web router.
- `types.ts` and Rust `model.rs` are the serialized domain contract. There is
  already one Project model: canonical directory identity, language/framework
  description, preferred IDE, notes, commands, last launch, and Resume plan.
  Capsules, workflows, sessions, and activity refer to that same project path.
- `api.ts` is the native IPC boundary. Rust commands dispatch blocking work to
  workers. `platform.rs` owns Windows process/terminal/URL adapters;
  `actions.rs` owns project launch and Resume orchestration with an injected
  launcher for tests. No generic shell/filesystem plugin is exposed to the UI.
- Discovery is explicit, bounded, cancellable, and skips generated/link
  directories. Git inspection is read-only. Neither is a live file index.
- SQLite already stores projects, applications, commands, settings, activity,
  work sessions, context capsules, saved Resume workflows, and app/project rules.
- Ctrl+K already searches in-memory project/application/command/context metadata.
  It is not content search. The assistant currently parses supported intents;
  it is not an LLM. Named workflows are Resume plans, not a general automation
  engine. Account UI is not a connected communication service.
- Current visual components, bundled primary font, background, native window,
  voice UI, and reviewed launch flows should remain intact.

## This milestone

1. Replace repeated, non-atomic schema initialization with ordered transactional
   migrations. Retain existing tables and records; reject unknown newer schemas.
2. Add a validated command registry with metadata, source/permission policy,
   injected execution handlers, and explicit confirmation for reviewed actions.
   Route the palette and existing project/application launch surfaces through it.
3. Keep the existing Project as the common domain model. Resolve command targets
   against registered projects, never make a second palette/AI project model or
   accept arbitrary project paths as implicit registrations.
4. Persist launch/terminal/link permissions in existing settings, defaulted for
   older installations. Enforce them in Rust before OS side effects, including
   the existing assistant and saved workflows.
5. Make activity-off stop active session tracking and make clear-history behavior
   consistent with recent-project metadata. Keep explicitly saved notes/context.
6. Test command rejection/review, old database upgrade and reopen, privacy,
   launch/resume, and palette navigation. Build frontend and native app.

## Boundaries for extensions

Commands hold metadata and structured IDs/parameters, not arbitrary callbacks
inside every view. Views request an action, review where required, and dispatch
through the shared registry. Native handlers remain the final authority for
saved settings, registered targets, current command contents, and OS operations.
Client-side permission checks alone are not a security boundary. Remote origins
cannot dispatch local commands. Any future communication service must remain
isolated from native execution.

`Project.path` remains the persisted identity in this release. A future move/
rename feature needs a transactional identity migration rather than rewriting
paths opportunistically. New services should consume the same Project/Detail
contract, or explicit references to it, instead of copying project state.

Activity describes **launches**, not shell exit status or foreground attention.
External terminal output is not captured; work time is approximate process
presence. Do not call it managed execution or successful command completion.

## Subsequent coherent phases

1. Command center: keep Resume/recent context prominent, add pinned app actions,
   and improve contextual palette suggestions using the shared command system.
2. Search: opt-in registered roots, ignore policy, incremental local index,
   grouped results, and open/reveal workflow. Optional semantic indexing later.
3. AI: provider interface, OS credential storage, explicit removable context,
   local model support, search/Git/notes integration, and reviewed suggestions.
4. Automation: typed persisted steps, managed execution, cancellation, logs,
   permissions, then builder UI. No unattended raw shell endpoint.
5. Communication: separate authenticated server, WebSockets, channels/messages,
   then typed project/file references. No implicit source uploads or remotely
   executable message payloads.

Do not expose unfinished modules as working features. Add one tested end-to-end
workflow at a time. Existing presentation preferences remain in local webview
storage for now; workspace data and execution permissions live in SQLite.
