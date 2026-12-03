import { DeadlineExpiredError } from "@tron-walletcli/plugin-sdk/application";
import type { ExecutionDeadline } from "@tron-walletcli/plugin-sdk/application";

// Monotonic milliseconds; wall-clock changes must not move the end of a request.
export type MonotonicNow = () => number;

// The time limit of one server request. `limitMs` 0 means no limit: the signal never aborts.
export class RequestTimer implements ExecutionDeadline {
  readonly #controller = new AbortController();
  readonly #now: MonotonicNow;
  readonly #endsAt: number;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(limitMs: number, now: MonotonicNow = () => performance.now()) {
    this.#now = now;
    this.#endsAt = limitMs > 0 ? now() + limitMs : Number.POSITIVE_INFINITY;
    if (limitMs > 0) this.#arm();
  }

  get signal(): AbortSignal {
    return this.#controller.signal;
  }

  remainingMs(): number {
    if (this.#controller.signal.aborted) return 0;
    return Math.max(0, this.#endsAt - this.#now());
  }

  // Compares elapsed time itself, so a timer that has not fired yet cannot extend the limit.
  expired(): boolean {
    if (!this.#controller.signal.aborted && this.#now() >= this.#endsAt) this.#expire();
    return this.#controller.signal.aborted;
  }

  assertActive(): void {
    if (this.expired()) throw new DeadlineExpiredError();
  }

  // Stops the timer so the process can end; the timer keeps answering from elapsed time.
  dispose(): void {
    if (this.#timer !== undefined) clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  #arm(): void {
    const left = this.#endsAt - this.#now();
    if (left <= 0) {
      this.#expire();
      return;
    }
    // A timer can fire early relative to the clock; re-arm for what is left.
    this.#timer = setTimeout(() => this.#arm(), left);
  }

  #expire(): void {
    this.dispose();
    this.#controller.abort(new DeadlineExpiredError());
  }
}
