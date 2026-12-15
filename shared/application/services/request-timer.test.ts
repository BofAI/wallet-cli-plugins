import { afterEach, describe, expect, it, vi } from "vitest";
import { DeadlineExpiredError } from "@tron-walletcli/plugin-sdk/application";
import { RequestTimer } from "./request-timer.js";

afterEach(() => vi.useRealTimers());

describe("RequestTimer", () => {
  it("aborts its signal with DeadlineExpiredError when the limit ends", async () => {
    vi.useFakeTimers();
    const timer = new RequestTimer(1000);
    await vi.advanceTimersByTimeAsync(999);
    expect(timer.signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(timer.signal.aborted).toBe(true);
    expect(timer.signal.reason).toBeInstanceOf(DeadlineExpiredError);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reports the time that is left", () => {
    let now = 0;
    const timer = new RequestTimer(1000, () => now);
    expect(timer.remainingMs()).toBe(1000);
    now = 400;
    expect(timer.remainingMs()).toBe(600);
    now = 1500;
    expect(timer.remainingMs()).toBe(0);
    timer.dispose();
  });

  it("is expired once the time is spent, before its timer has fired", () => {
    let now = 0;
    const timer = new RequestTimer(1000, () => now);
    now = 999;
    expect(timer.expired()).toBe(false);
    now = 1000;
    expect(timer.expired()).toBe(true);
    expect(timer.signal.aborted).toBe(true);
    expect(timer.remainingMs()).toBe(0);
  });

  it("throws DeadlineExpiredError from assertActive once expired", () => {
    let now = 0;
    const timer = new RequestTimer(1000, () => now);
    expect(() => timer.assertActive()).not.toThrow();
    now = 1000;
    expect(() => timer.assertActive()).toThrow(DeadlineExpiredError);
  });

  it("never ends with a limit of 0", async () => {
    vi.useFakeTimers();
    let now = 0;
    const timer = new RequestTimer(0, () => now);
    expect(vi.getTimerCount()).toBe(0);
    now = Number.MAX_SAFE_INTEGER;
    await vi.advanceTimersByTimeAsync(2_147_483_647);
    expect(timer.remainingMs()).toBe(Number.POSITIVE_INFINITY);
    expect(timer.expired()).toBe(false);
    expect(timer.signal.aborted).toBe(false);
  });

  it("clears its timer when disposed", () => {
    vi.useFakeTimers();
    const timer = new RequestTimer(1000);
    expect(vi.getTimerCount()).toBe(1);
    timer.dispose();
    expect(vi.getTimerCount()).toBe(0);
    expect(timer.signal.aborted).toBe(false);
  });

  it("re-arms when its timer fires before the monotonic clock reaches the end", async () => {
    vi.useFakeTimers();
    let now = 0;
    const timer = new RequestTimer(1000, () => now);
    now = 900;
    await vi.advanceTimersByTimeAsync(1000);
    expect(timer.signal.aborted).toBe(false);
    now = 1000;
    await vi.advanceTimersByTimeAsync(100);
    expect(timer.signal.aborted).toBe(true);
  });

  it("measures elapsed time from the monotonic clock, not the wall clock", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const timer = new RequestTimer(1000);
    vi.setSystemTime(Date.now() + 10_000);
    expect(timer.expired()).toBe(false);
    timer.dispose();
  });
});
