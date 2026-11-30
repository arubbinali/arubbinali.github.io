import type { api } from "../api";
import type { AssistantAction, AssistantCatalog, Project, Snapshot, WorkspaceView } from "../types";
import { CommandRegistry } from "./registry";

export const projectActionIds = {
  open: "project.openInIDE",
  terminal: "project.openTerminal",
  run: "project.run",
  resume: "project.resume",
  url: "project.openUrl",
} as const;
export type ProjectAction = keyof typeof projectActionIds;
export const workspaceViews = ["Home", "Projects", "Commands", "Tools", "Stats", "Activity", "Settings", "Profile"] as const;

const identifier = { type: "string", required: true, minLength: 1, maxLength: 32768 } as const;
const optionalCommand = { type: "string", minLength: 1, maxLength: 8000 } as const;

// Depend on a narrow service contract, never import native invocation into views.
export interface WorkspaceCommandServices {
  getWorkspace(): Snapshot;
  getCatalog(): AssistantCatalog;
  navigate(view: WorkspaceView): void;
  select(project: Project, tab?: string): void;
  openSearch(): void;
  addProject(): Promise<void>;
  native: Pick<typeof api, "act" | "launchIde" | "executeAssistantAction" | "runWorkflow">;
}

export function requireProject(workspace: Snapshot, path: string): Project {
  const project = workspace.projects.find((item) => item.path === path);
  if (!project) throw new Error("This project is no longer in your workspace. Add it before using this action.");
  return project;
}

export function createWorkspaceCommands(services: WorkspaceCommandServices) {
  const registry = new CommandRegistry();
  const project = (path: string) => requireProject(services.getWorkspace(), path);
  registry.register({
    id: "navigation.open", name: "Open section", description: "Navigate within your local workspace", category: "Navigation", permission: "local",
    parameters: { view: { type: "enum", required: true, values: workspaceViews } },
    handler: ({ view }) => services.navigate(view),
  });
  registry.register({
    id: "search.open", name: "Search Doaorel", description: "Find projects, applications, commands, and saved context", category: "Navigation", shortcut: "Ctrl+K", permission: "local", parameters: {},
    handler: () => services.openSearch(),
  });
  registry.register({
    id: "project.add", name: "Add a project", description: "Choose a local folder; nothing is launched", category: "Project", permission: "local", parameters: {},
    handler: () => services.addProject(),
  });
  registry.register({
    id: "project.open", name: "Open project", description: "Inspect a registered project in Doaorel", category: "Project", permission: "local",
    parameters: { projectPath: identifier },
    handler: ({ projectPath }) => services.select(project(projectPath)),
  });
  registry.register({
    id: "project.context", name: "Open saved context", description: "Read project memories saved on this device", category: "Context", permission: "local",
    parameters: { projectPath: identifier },
    handler: ({ projectPath }) => services.select(project(projectPath), "Memory"),
  });
  const labels: Record<ProjectAction, [string, string]> = {
    open: ["Open in preferred IDE", "Launch the configured IDE in this project"],
    terminal: ["Open project terminal", "Open the configured shell in this project"],
    run: ["Run project command", "Launch the exact reviewed saved or detected command"],
    resume: ["Resume project", "Review and restore the saved project launch plan"],
    url: ["Open development URL", "Open this project's configured website"],
  };
  for (const action of Object.keys(projectActionIds) as ProjectAction[]) {
    registry.register({
      id: projectActionIds[action], name: labels[action][0], description: labels[action][1], category: "Project",
      permission: "execute", requiresConfirmation: true,
      parameters: { projectPath: identifier, commandId: optionalCommand, expectedCommand: optionalCommand },
      handler: ({ projectPath, commandId, expectedCommand }) => {
        project(projectPath);
        if (action === "run" && (!commandId || !expectedCommand)) {
          throw new Error("Choose and review a project command before running it.");
        }
        return services.native.act(projectPath, action, commandId, expectedCommand);
      },
    });
  }
  registry.register({
    id: "app.launch", name: "Launch application", description: "Open a registered or detected application", category: "Application", permission: "execute",
    parameters: { id: identifier, kind: { type: "enum", required: true, values: ["configured", "discovered"] } },
    handler: ({ id, kind }) => {
      if (kind === "configured") {
        if (!services.getWorkspace().ides.some((ide) => ide.id === id)) throw new Error("Application is no longer configured.");
        return services.native.launchIde(id);
      }
      const app = services.getCatalog().apps.find((item) => item.id === id);
      if (!app) throw new Error("Application is no longer available.");
      return services.native.executeAssistantAction({ id, kind: "launchApp", appId: id, label: app.name, detail: app.category });
    },
  });
  registry.register({
    id: "url.open", name: "Open website", description: "Open an explicitly selected HTTP(S) website", category: "Application", permission: "execute",
    parameters: { url: identifier },
    handler: ({ url }) => {
      validateWebUrl(url);
      return services.native.executeAssistantAction({ id: "url.open", kind: "openUrl", url, label: "Open website", detail: url });
    },
  });
  registry.register({
    id: "browser.openInProfile", name: "Open in browser profile", description: "Open a website in an explicitly selected browser profile", category: "Application", permission: "execute",
    parameters: { url: identifier, browserId: identifier, profileDirectory: identifier },
    handler: ({ url, browserId, profileDirectory }) => {
      validateWebUrl(url);
      if (!services.getCatalog().profiles.some((profile) => profile.browserId === browserId && profile.directory === profileDirectory)) {
        throw new Error("Browser profile is no longer available.");
      }
      return services.native.executeAssistantAction({ id: "browser.openInProfile", kind: "openInProfile", url, browserId, profileDirectory, label: "Open in browser profile", detail: url });
    },
  });
  registry.register({
    id: "workflow.run", name: "Run saved launch workflow", description: "Launch a reviewed project Resume plan", category: "Workflow", permission: "execute", requiresConfirmation: true,
    parameters: { projectPath: identifier, id: identifier, expectedCommand: optionalCommand },
    handler: ({ projectPath, id, expectedCommand }) => {
      project(projectPath);
      return services.native.runWorkflow(projectPath, id, expectedCommand);
    },
  });
  return registry;
}

function validateWebUrl(value: string) {
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only HTTP(S) websites can be opened.");
}

/** Review UI calls this only after approval; arbitrary assistant text is never executed. */
export function dispatchAssistantAction(registry: CommandRegistry, action: AssistantAction) {
  const context = { source: "assistant", confirmed: true } as const;
  switch (action.kind) {
    case "launchApp": return registry.execute<string>("app.launch", { id: action.appId, kind: "discovered" }, context);
    case "openUrl": return registry.execute<string>("url.open", { url: action.url }, context);
    case "openInProfile": return registry.execute<string>("browser.openInProfile", { url: action.url, browserId: action.browserId, profileDirectory: action.profileDirectory }, context);
    default: return Promise.reject(new Error("Unsupported assistant action."));
  }
}
