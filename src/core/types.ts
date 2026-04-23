import type { ExecaError } from "execa";

export type AgentId = "claude-code" | "codex";
export type AddonId = "optimize-token-reduction" | "rag-memory" | "hermes-agent";

export interface DoctorCheck {
  id: string;
  label: string;
  status: "ok" | "warn" | "error";
  message: string;
}

export interface CommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export interface CommandRunner {
  run(command: string, args?: string[], options?: RunOptions): Promise<CommandResult>;
}

export interface RunOptions {
  cwd?: string;
  input?: string;
  env?: NodeJS.ProcessEnv;
  reject?: boolean;
}

export interface PromptClient {
  confirm(message: string, initialValue?: boolean): Promise<boolean>;
  select<T>(message: string, choices: Choice<T>[]): Promise<T>;
  checkbox<T>(message: string, choices: Choice<T>[]): Promise<T[]>;
  selectAddons(message: string, addons: AddonTreeChoice[]): Promise<SelectedAddon[]>;
}

export interface Choice<T> {
  value: T;
  name: string;
  description?: string;
  disabled?: boolean | string;
}

export interface AddonOptionDefinition {
  id: string;
  label: string;
  description: string;
}

export interface AddonTreeChoice {
  addon: AddonDefinition;
  disabled?: boolean | string;
}

export interface ToolkitPaths {
  homeDir: string;
  rootDir: string;
  manifestPath: string;
  logsDir: string;
  backupsDir: string;
  runtimeDir: string;
  promptsDir: string;
  pluginsDir: string;
  dataDir: string;
  binDir: string;
}

export interface McpServerConfig {
  type?: "stdio" | "http";
  command?: string;
  args?: string[];
  url?: string;
  headers?: Record<string, string>;
  env?: Record<string, string>;
}

export interface ManagedAsset {
  relativePath: string;
  content: string;
  executable?: boolean;
}

export interface PluginContribution {
  id: string;
  name: string;
  description: string;
}

export interface AddonContribution {
  promptFragment: string;
  assets: ManagedAsset[];
  plugins: PluginContribution[];
  mcpServers: Record<string, McpServerConfig>;
  notes: string[];
}

export interface AddonDefinition {
  id: AddonId;
  label: string;
  description: string;
  supportsAgents: AgentId[];
  options?: AddonOptionDefinition[];
  buildContribution(paths: ToolkitPaths, agentId: AgentId, selectedOptionIds?: string[]): AddonContribution;
  planCommands?(context: RuntimeContext, selectedOptionIds?: string[]): string[];
  install?(context: RuntimeContext, selectedOptionIds?: string[]): Promise<void>;
  verify(context: VerificationContext, selectedOptionIds?: string[]): Promise<VerificationResult>;
}

export interface SelectedAddon {
  addon: AddonDefinition;
  selectedOptionIds: string[];
}

export interface AgentDetection {
  installed: boolean;
  commandAvailable: boolean;
  configPaths: string[];
  warnings: string[];
}

export interface AgentValidation {
  ok: boolean;
  warnings: string[];
}

export interface AgentDefinition {
  id: AgentId;
  label: string;
  installCommand: {
    command: string;
    args: string[];
  };
  detect(context: RuntimeContext): Promise<AgentDetection>;
  validate(context: RuntimeContext): Promise<AgentValidation>;
  repair(context: RuntimeContext): Promise<void>;
  applyAddon(context: AgentInstallContext): Promise<AgentApplyResult>;
  verify(context: VerificationContext): Promise<VerificationResult>;
}

export interface InstallPlan {
  agent: AgentId;
  addons: AddonId[];
  filesToWrite: string[];
  configTargets: string[];
  pluginIds: string[];
  mcpServerIds: string[];
  commands: string[];
  notes: string[];
}

export interface InstallManifest {
  version: 1;
  updatedAt: string;
  agents: Partial<Record<AgentId, InstalledAgentState>>;
}

export interface InstalledAgentState {
  addons: AddonId[];
  promptPath: string;
  touchedFiles: string[];
  plugins: string[];
  mcpServers: string[];
  lastInstalledAt: string;
}

export interface RuntimeContext {
  cwd: string;
  paths: ToolkitPaths;
  runner: CommandRunner;
}

export interface AgentInstallContext extends RuntimeContext {
  agent: AgentDefinition;
  addon: AddonDefinition;
  selectedOptionIds: string[];
  contribution: AddonContribution;
  activeAddons: SelectedAddon[];
  manifest: InstallManifest;
}

export interface AgentApplyResult {
  touchedFiles: string[];
  promptPath: string;
  pluginIds: string[];
  mcpServerIds: string[];
}

export interface VerificationContext extends RuntimeContext {
  agent?: AgentDefinition;
  addon?: AddonDefinition;
}

export interface VerificationResult {
  ok: boolean;
  details: string[];
}

export interface LoggedError extends Error {
  cause?: ExecaError | unknown;
}
