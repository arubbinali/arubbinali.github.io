/**
 * The shared, UI-independent entry point for application actions.
 *
 * Parameters intentionally contain data, not shell commands or executable code.
 * A handler must resolve project/application IDs against the current workspace.
 * Native permissions and path validation remain the final security boundary.
 */
export type CommandSource = "user" | "assistant" | "automation" | "remote";
export type CommandPermission = "read" | "local" | "execute";

interface ParameterBase {
  description?: string;
  required?: boolean;
}

export type CommandParameter = ParameterBase & (
  | { type: "string"; minLength?: number; maxLength?: number }
  | { type: "number"; integer?: boolean; min?: number; max?: number }
  | { type: "boolean" }
  | { type: "enum"; values: readonly string[] }
);

export type CommandParameterSchema = Readonly<Record<string, CommandParameter>>;
export type CommandValue = string | number | boolean;
export type CommandValues = Readonly<Record<string, CommandValue>>;

type ParameterValue<P extends CommandParameter> =
  P extends { type: "number" } ? number :
  P extends { type: "boolean" } ? boolean :
  P extends { type: "enum"; values: readonly (infer V)[] } ? V : string;

/** Required fields remain required, and each handler receives its actual scalar types. */
export type CommandParameters<S extends CommandParameterSchema> = {
  [K in keyof S as S[K] extends { required: true } ? K : never]: ParameterValue<S[K]>;
} & {
  [K in keyof S as S[K] extends { required: true } ? never : K]?: ParameterValue<S[K]>;
};

export interface CommandContext {
  source: CommandSource;
  /** Set only after the user approves this particular action and its parameters. */
  confirmed?: boolean;
}

export interface CommandMetadata<S extends CommandParameterSchema = CommandParameterSchema> {
  id: string;
  name: string;
  description: string;
  category: string;
  shortcut?: string;
  permission: CommandPermission;
  /** Required for shell/destructive actions even when directly initiated by a user. */
  requiresConfirmation?: boolean;
  parameters: S;
}

export interface CommandDefinition<S extends CommandParameterSchema> extends CommandMetadata<S> {
  handler: (parameters: CommandParameters<S>, context: Readonly<CommandContext>) => unknown | Promise<unknown>;
}

export interface CommandAuthorizationRequest {
  command: Readonly<CommandMetadata>;
  parameters: CommandValues;
  context: Readonly<CommandContext>;
}

export interface CommandRegistryOptions {
  /** Additional application policy. Throw or return false to deny execution. */
  authorize?: (request: CommandAuthorizationRequest) => boolean | void | Promise<boolean | void>;
}

export type CommandErrorCode =
  | "duplicate_command"
  | "unknown_command"
  | "invalid_command"
  | "invalid_parameters"
  | "permission_denied"
  | "confirmation_required";

export class CommandError extends Error {
  constructor(public readonly code: CommandErrorCode, message: string) {
    super(message);
    this.name = "CommandError";
  }
}

interface RegisteredCommand {
  metadata: Readonly<CommandMetadata>;
  handler: (parameters: CommandValues, context: Readonly<CommandContext>) => unknown | Promise<unknown>;
}

const own = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);
const safeName = (name: string) => name !== "__proto__" && name !== "prototype" && name !== "constructor";

function invalidParameter(name: string, reason: string): never {
  throw new CommandError("invalid_parameters", `Invalid parameter "${name}": ${reason}.`);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function validateValues(schema: CommandParameterSchema, supplied: unknown): CommandValues {
  if (!isPlainRecord(supplied)) {
    throw new CommandError("invalid_parameters", "Command parameters must be a plain object.");
  }
  if (Object.getOwnPropertySymbols(supplied).length) {
    throw new CommandError("invalid_parameters", "Symbol parameters are not supported.");
  }
  for (const name of Object.getOwnPropertyNames(supplied)) {
    if (!safeName(name) || !own(schema, name)) invalidParameter(name, "unknown parameter");
    if (!Object.getOwnPropertyDescriptor(supplied, name)?.hasOwnProperty("value")) {
      invalidParameter(name, "accessor properties are not supported");
    }
  }
  const values: Record<string, CommandValue> = {};
  for (const [name, parameter] of Object.entries(schema)) {
    if (!own(supplied, name)) {
      if (parameter.required) invalidParameter(name, "required value is missing");
      continue;
    }
    const value = supplied[name];
    switch (parameter.type) {
      case "string": {
        if (typeof value !== "string") invalidParameter(name, "expected a string");
        if (value.includes("\0")) invalidParameter(name, "null characters are not allowed");
        if (parameter.minLength !== undefined && value.length < parameter.minLength) {
          invalidParameter(name, `must contain at least ${parameter.minLength} characters`);
        }
        if (parameter.maxLength !== undefined && value.length > parameter.maxLength) {
          invalidParameter(name, `must contain at most ${parameter.maxLength} characters`);
        }
        values[name] = value;
        break;
      }
      case "number": {
        if (typeof value !== "number" || !Number.isFinite(value)) invalidParameter(name, "expected a finite number");
        if (parameter.integer && !Number.isSafeInteger(value)) invalidParameter(name, "expected a safe integer");
        if (parameter.min !== undefined && value < parameter.min) invalidParameter(name, `minimum is ${parameter.min}`);
        if (parameter.max !== undefined && value > parameter.max) invalidParameter(name, `maximum is ${parameter.max}`);
        values[name] = value;
        break;
      }
      case "boolean": {
        if (typeof value !== "boolean") invalidParameter(name, "expected a boolean");
        values[name] = value;
        break;
      }
      case "enum": {
        if (typeof value !== "string" || !parameter.values.includes(value)) {
          invalidParameter(name, "value is not an allowed option");
        }
        values[name] = value;
        break;
      }
    }
  }
  return Object.freeze(values);
}

function copyMetadata<S extends CommandParameterSchema>(definition: CommandDefinition<S>): Readonly<CommandMetadata> {
  for (const field of ["id", "name", "description", "category"] as const) {
    if (typeof definition[field] !== "string" || !definition[field].trim()) {
      throw new CommandError("invalid_command", `Command ${field} must be a non-empty string.`);
    }
  }
  if (!["read", "local", "execute"].includes(definition.permission) || typeof definition.handler !== "function") {
    throw new CommandError("invalid_command", `Command "${definition.id}" has an invalid permission or handler.`);
  }
  if (!isPlainRecord(definition.parameters)) {
    throw new CommandError("invalid_command", "The parameter schema must be a plain object.");
  }
  const parameters: Record<string, CommandParameter> = {};
  for (const [name, parameter] of Object.entries(definition.parameters)) {
    if (!name.trim() || !safeName(name) || !isPlainRecord(parameter)) {
      throw new CommandError("invalid_command", `Invalid parameter schema for "${name}".`);
    }
    if (!["string", "number", "boolean", "enum"].includes(parameter.type)) {
      throw new CommandError("invalid_command", `Unsupported parameter type for "${name}".`);
    }
    if (parameter.type === "enum") {
      if (!Array.isArray(parameter.values) || !parameter.values.length || parameter.values.some(value => typeof value !== "string")) {
        throw new CommandError("invalid_command", `Enum parameter "${name}" needs allowed string values.`);
      }
      parameters[name] = Object.freeze({ ...parameter, values: Object.freeze([...parameter.values]) });
    } else {
      parameters[name] = Object.freeze({ ...parameter });
    }
  }
  return Object.freeze({
    id: definition.id,
    name: definition.name,
    description: definition.description,
    category: definition.category,
    shortcut: definition.shortcut,
    permission: definition.permission,
    requiresConfirmation: definition.requiresConfirmation,
    parameters: Object.freeze(parameters),
  });
}

export class CommandRegistry {
  private readonly commands = new Map<string, RegisteredCommand>();

  constructor(private readonly options: CommandRegistryOptions = {}) {}

  register<const S extends CommandParameterSchema>(definition: CommandDefinition<S>): this {
    if (this.commands.has(definition.id)) {
      throw new CommandError("duplicate_command", `Command "${definition.id}" is already registered.`);
    }
    const metadata = copyMetadata(definition);
    const handler = definition.handler;
    this.commands.set(metadata.id, {
      metadata,
      handler: (parameters, context) => handler(parameters as CommandParameters<S>, context),
    });
    return this;
  }

  /** Public metadata contains no execution handlers and cannot be mutated. */
  list(): readonly Readonly<CommandMetadata>[] {
    return Object.freeze([...this.commands.values()].map(command => command.metadata));
  }

  get(id: string): Readonly<CommandMetadata> | undefined {
    return this.commands.get(id)?.metadata;
  }

  /** Validate and snapshot parameters before displaying an action review. No handler runs. */
  validate(id: string, parameters: unknown = {}): CommandValues {
    return validateValues(this.requireCommand(id).metadata.parameters, parameters);
  }

  async execute<Result = unknown>(id: string, parameters: unknown = {}, context: CommandContext = { source: "user" }): Promise<Result> {
    const command = this.requireCommand(id);
    const values = validateValues(command.metadata.parameters, parameters);
    if (!context || !["user", "assistant", "automation", "remote"].includes(context.source)) {
      throw new CommandError("permission_denied", "Command source is not recognized.");
    }
    const executionContext: Readonly<CommandContext> = Object.freeze({ source: context.source, confirmed: context.confirmed === true });
    if (executionContext.source === "remote" && command.metadata.permission !== "read") {
      throw new CommandError("permission_denied", "Remote messages cannot change local state or execute actions.");
    }
    if ((command.metadata.requiresConfirmation || (command.metadata.permission === "execute" && executionContext.source !== "user")) && !executionContext.confirmed) {
      throw new CommandError("confirmation_required", `Review and confirm "${command.metadata.name}" before running it.`);
    }
    const allowed = await this.options.authorize?.({ command: command.metadata, parameters: values, context: executionContext });
    if (allowed === false) {
      throw new CommandError("permission_denied", `Permission denied for "${command.metadata.name}".`);
    }
    return await command.handler(values, executionContext) as Result;
  }

  private requireCommand(id: string): RegisteredCommand {
    const command = this.commands.get(id);
    if (!command) throw new CommandError("unknown_command", `Command "${id}" is not registered.`);
    return command;
  }
}
