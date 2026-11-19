import { ExecutionError } from "@tron-walletcli/plugin-sdk/domain";
import type { ExecutionDeadline, PluginLifetime } from "@tron-walletcli/plugin-sdk/application";
import type {
  X402DaemonLog,
  X402ServeDetails,
  X402ServerHandle,
} from "../../../application/ports/x402-server.js";

// Starts a detached copy of this CLI as the child.
export type DaemonLauncher = PluginLifetime["startDetached"];

// How this process takes part in a detached server.
export interface DaemonRole {
  // True in the detached child, which serves in the foreground.
  readonly child: boolean;
  // The environment the parent hands to the child; it marks the child as one.
  childEnv(): NodeJS.ProcessEnv;
}

// Announce the detached daemon only after its listener is ready within the start-up deadline;
// a child that fails or is late is stopped.
export async function startX402Daemon(
  createLog: () => Promise<X402DaemonLog>,
  startup: ExecutionDeadline,
  env: NodeJS.ProcessEnv,
  launch: DaemonLauncher,
): Promise<X402ServerHandle> {
  startup.assertActive();
  const log = await createLog();
  const logFile = log.path;
  // The child resolves every global and command option from this run's arguments.
  const child = launch({ argv: process.argv.slice(2), env, stderr: log.fd });
  await log.close();
  try {
    const details = await new Promise<X402ServeDetails>((resolve, reject) => {
      const cleanup = () => {
        startup.signal.removeEventListener("abort", late);
        child.off("error", fail);
        child.off("exit", fail);
        child.off("message", ready);
      };
      const fail = () => {
        cleanup();
        reject(
          new ExecutionError("provider_error", "x402 daemon failed to start; inspect its log", {
            logFile,
          }),
        );
      };
      const late = () => {
        cleanup();
        reject(
          new ExecutionError(
            "timeout",
            "x402 daemon was not ready within the time limit and was stopped; inspect its log",
            { logFile },
          ),
        );
      };
      const ready = (message: unknown) => {
        if (!message || typeof message !== "object" || !("x402Ready" in message)) return;
        // The timer may not have fired yet; a late ready still fails.
        if (startup.expired()) return late();
        cleanup();
        resolve((message as { x402Ready: X402ServeDetails }).x402Ready);
      };
      child.once("error", fail);
      child.once("exit", fail);
      child.on("message", ready);
      if (startup.expired()) late();
      else startup.signal.addEventListener("abort", late, { once: true });
    });
    if (child.connected) child.disconnect();
    child.unref();
    return {
      details: { ...details, daemon: true, pid: child.pid, logFile },
      close: async () => {
        child.kill("SIGTERM");
      },
    };
  } catch (error) {
    child.kill("SIGTERM");
    if (child.connected) child.disconnect();
    throw error;
  }
}
