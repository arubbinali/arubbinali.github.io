import { describe, expect, it, vi } from "vitest";
import { CommandError, CommandRegistry } from "./registry";
import type { CommandContext, CommandDefinition, CommandParameterSchema } from "./registry";

function registerExample(registry = new CommandRegistry(), handler = vi.fn()) {
  registry.register({
    id: "project.open",
    name: "Open project",
    description: "Select a registered project in the workspace",
    category: "Projects",
    shortcut: "Ctrl+K",
    permission: "local",
    parameters: {
      projectPath: { type: "string", required: true, minLength: 1, maxLength: 1024 },
      tab: { type: "enum", values: ["Overview", "Memory"] },
    },
    handler,
  });
  return { registry, handler };
}

describe("command registry", () => {
  it("provides searchable metadata without exposing handlers", () => {
    const { registry } = registerExample();
    expect(registry.list()).toHaveLength(1);
    expect(registry.get("project.open")).toMatchObject({
      id: "project.open", name: "Open project", category: "Projects", shortcut: "Ctrl+K", permission: "local",
    });
    expect(registry.get("project.open")).not.toHaveProperty("handler");
    expect(registry.get("missing")).toBeUndefined();
    expect(Object.isFrozen(registry.list())).toBe(true);
    expect(Object.isFrozen(registry.get("project.open"))).toBe(true);
  });

  it("rejects duplicate registrations without replacing the first handler", async () => {
    const { registry, handler } = registerExample();
    expect(() => registerExample(registry)).toThrow('Command "project.open" is already registered');
    await registry.execute("project.open", { projectPath: "C:\\Projects\\Doaorel" });
    expect(handler).toHaveBeenCalledOnce();
  });

  it("rejects unknown commands before any handler or authorization callback", async () => {
    const authorize = vi.fn();
    const registry = new CommandRegistry({ authorize });
    expect(() => registry.validate("missing")).toThrow(CommandError);
    await expect(registry.execute("missing")).rejects.toMatchObject({ code: "unknown_command" });
    expect(authorize).not.toHaveBeenCalled();
  });

  it("validates a fresh immutable parameter snapshot without executing", () => {
    const { registry, handler } = registerExample();
    const original = { projectPath: "C:\\Projects\\Doaorel", tab: "Memory" };
    const snapshot = registry.validate("project.open", original);
    original.tab = "Overview";
    expect(snapshot).toEqual({ projectPath: original.projectPath, tab: "Memory" });
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(handler).not.toHaveBeenCalled();
  });

  it.each([
    [{}, "required value is missing"],
    [{ projectPath: "" }, "at least 1"],
    [{ projectPath: "a".repeat(1025) }, "at most 1024"],
    [{ projectPath: "C:\\example\0" }, "null characters"],
    [{ projectPath: 5 }, "expected a string"],
    [{ projectPath: "C:\\example", tab: "Terminal" }, "not an allowed option"],
    [{ projectPath: "C:\\example", command: "del /s" }, "unknown parameter"],
    [{ projectPath: "C:\\example", tab: undefined }, "not an allowed option"],
  ])("rejects invalid parameter values (%j)", async (parameters, message) => {
    const { registry, handler } = registerExample();
    await expect(registry.execute("project.open", parameters)).rejects.toThrow(message);
    expect(handler).not.toHaveBeenCalled();
  });

  it.each([null, [], "C:\\Project", new Date()])("rejects a non-object parameter payload (%j)", async parameters => {
    const { registry, handler } = registerExample();
    await expect(registry.execute("project.open", parameters)).rejects.toMatchObject({ code: "invalid_parameters" });
    expect(handler).not.toHaveBeenCalled();
  });

  it("rejects prototype and accessor payloads without evaluating accessors", () => {
    const { registry } = registerExample();
    const getter = vi.fn(() => "C:\\Project");
    const accessor = Object.defineProperty({}, "projectPath", { get: getter, enumerable: true });
    expect(() => registry.validate("project.open", accessor)).toThrow("accessor");
    expect(getter).not.toHaveBeenCalled();
    expect(() => registry.validate("project.open", JSON.parse('{"projectPath":"test","__proto__":{}}'))).toThrow("unknown parameter");
    expect(() => registry.validate("project.open", Object.create({ projectPath: "test" }))).toThrow("plain object");
    expect(() => registry.validate("project.open", { projectPath: "test", [Symbol("payload")]: "test" })).toThrow("Symbol");
  });

  it("infers typed required and optional handler parameters and returns handler results", async () => {
    const registry = new CommandRegistry();
    registry.register({
      id: "session.rename", name: "Name session", description: "Update a session label", category: "Sessions", permission: "local",
      parameters: {
        id: { type: "number", integer: true, min: 1, required: true },
        name: { type: "string", required: true },
        pinned: { type: "boolean" },
        tab: { type: "enum", values: ["Overview", "Memory"], required: true },
      },
      handler: ({ id, name, pinned, tab }) => {
        const typedId: number = id;
        const typedName: string = name;
        const typedPinned: boolean | undefined = pinned;
        const typedTab: "Overview" | "Memory" = tab;
        return { typedId, typedName, typedPinned, typedTab };
      },
    });
    await expect(registry.execute("session.rename", { id: 1, name: "Launch", tab: "Memory" })).resolves.toEqual({
      typedId: 1, typedName: "Launch", typedPinned: undefined, typedTab: "Memory",
    });
  });

  it("rejects invalid numbers and booleans without coercion", () => {
    const registry = new CommandRegistry();
    registry.register({
      id: "session.option", name: "Session options", description: "Update session settings", category: "Sessions", permission: "local",
      parameters: { count: { type: "number", integer: true, min: 1, max: 100 }, enabled: { type: "boolean" } },
      handler: vi.fn(),
    });
    for (const count of [NaN, Infinity, -1, 0, 1.5, 101, "2"]) {
      expect(() => registry.validate("session.option", { count })).toThrow(CommandError);
    }
    expect(() => registry.validate("session.option", { enabled: "true" })).toThrow("expected a boolean");
    expect(registry.validate("session.option", { count: 2, enabled: false })).toEqual({ count: 2, enabled: false });
  });

  it("snapshots schema and handler at registration", async () => {
    const registry = new CommandRegistry();
    const values = ["Overview", "Memory"];
    const initialHandler = vi.fn();
    const definition: CommandDefinition<CommandParameterSchema> = {
      id: "workspace.tab", name: "Choose tab", description: "Choose a workspace tab", category: "Workspace", permission: "local",
      parameters: { tab: { type: "enum", values, required: true } }, handler: initialHandler,
    };
    registry.register(definition);
    values.push("Terminal");
    definition.handler = vi.fn();
    definition.permission = "read";
    expect(() => registry.validate("workspace.tab", { tab: "Terminal" })).toThrow("not an allowed option");
    expect(registry.get("workspace.tab")?.permission).toBe("local");
    await registry.execute("workspace.tab", { tab: "Memory" });
    expect(initialHandler).toHaveBeenCalledOnce();
    expect(definition.handler).not.toHaveBeenCalled();
  });
});

describe("command authorization", () => {
  function executable(options: { requiresConfirmation?: boolean; authorize?: () => boolean | void | Promise<boolean | void> } = {}) {
    const handler = vi.fn(() => "launched");
    const registry = new CommandRegistry({ authorize: options.authorize });
    registry.register({
      id: "app.launch", name: "Launch application", description: "Open a registered local application", category: "Applications", permission: "execute",
      requiresConfirmation: options.requiresConfirmation,
      parameters: { appId: { type: "string", required: true } }, handler,
    });
    return { registry, handler };
  }

  it("allows direct local user launches, preserving existing behavior", async () => {
    const { registry, handler } = executable();
    await expect(registry.execute("app.launch", { appId: "notepad" })).resolves.toBe("launched");
    expect(handler).toHaveBeenCalledWith({ appId: "notepad" }, { source: "user", confirmed: false });
  });

  it("requires explicit approval for commands marked as needing review", async () => {
    const { registry, handler } = executable({ requiresConfirmation: true });
    await expect(registry.execute("app.launch", { appId: "notepad" })).rejects.toMatchObject({ code: "confirmation_required" });
    expect(handler).not.toHaveBeenCalled();
    await registry.execute("app.launch", { appId: "notepad" }, { source: "user", confirmed: true });
    expect(handler).toHaveBeenCalledOnce();
  });

  it.each(["assistant", "automation"] as const)("requires user approval before %s executes local actions", async source => {
    const { registry, handler } = executable();
    await expect(registry.execute("app.launch", { appId: "notepad" }, { source })).rejects.toMatchObject({ code: "confirmation_required" });
    expect(handler).not.toHaveBeenCalled();
    await registry.execute("app.launch", { appId: "notepad" }, { source, confirmed: true });
    expect(handler).toHaveBeenCalledOnce();
  });

  it("never permits remote execution even with a claimed confirmation", async () => {
    const authorize = vi.fn(() => true);
    const { registry, handler } = executable({ authorize });
    await expect(registry.execute("app.launch", { appId: "notepad" }, { source: "remote", confirmed: true })).rejects.toMatchObject({ code: "permission_denied" });
    expect(handler).not.toHaveBeenCalled();
    expect(authorize).not.toHaveBeenCalled();
    const local = registerExample();
    await expect(local.registry.execute("project.open", { projectPath: "test" }, { source: "remote" })).rejects.toMatchObject({ code: "permission_denied" });
  });

  it("permits read-only remote queries while still applying injected policy", async () => {
    const authorize = vi.fn(() => true);
    const registry = new CommandRegistry({ authorize });
    registry.register({ id: "project.list", name: "List projects", description: "Return registered projects", category: "Projects", permission: "read", parameters: {}, handler: () => [] });
    await expect(registry.execute("project.list", {}, { source: "remote" })).resolves.toEqual([]);
    expect(authorize).toHaveBeenCalledOnce();
  });

  it("honors injected permission denials after built-in guards", async () => {
    const authorize = vi.fn(async () => false);
    const { registry, handler } = executable({ authorize });
    await expect(registry.execute("app.launch", { appId: "notepad" })).rejects.toMatchObject({ code: "permission_denied" });
    expect(authorize).toHaveBeenCalledWith({
      command: expect.objectContaining({ id: "app.launch", permission: "execute" }),
      parameters: { appId: "notepad" },
      context: { source: "user", confirmed: false },
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("propagates asynchronous policy and handler errors for UI reporting", async () => {
    const { registry, handler } = executable({ authorize: async () => { throw new Error("Launching applications is disabled"); } });
    await expect(registry.execute("app.launch", { appId: "notepad" })).rejects.toThrow("disabled");
    expect(handler).not.toHaveBeenCalled();
    const failed = executable();
    failed.handler.mockImplementation(() => { throw new Error("Application no longer exists"); });
    await expect(failed.registry.execute("app.launch", { appId: "notepad" })).rejects.toThrow("no longer exists");
  });

  it("rejects unknown sources and snapshots context before awaiting policy", async () => {
    const { registry, handler } = executable();
    await expect(registry.execute("app.launch", { appId: "notepad" }, { source: "untrusted" } as unknown as CommandContext)).rejects.toMatchObject({ code: "permission_denied" });
    const context: CommandContext = { source: "user" };
    const promise = registry.execute("app.launch", { appId: "notepad" }, context);
    context.source = "remote";
    await promise;
    expect(handler).toHaveBeenCalledWith({ appId: "notepad" }, { source: "user", confirmed: false });
  });
});
