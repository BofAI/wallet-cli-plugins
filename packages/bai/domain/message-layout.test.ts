import { describe, expect, it } from "vitest";
import { errorMessage, inputRef } from "@tron-walletcli/plugin-sdk/domain";
import { replaceMessageLayout } from "./message-layout.js";

describe("replaceMessageLayout", () => {
  it("rewrites authored layout without touching references or external values", () => {
    const message = errorMessage`use ${inputRef("out")} for ${"a; old"}; old`;
    const rewritten = replaceMessageLayout(message, /; old/g, "; new");
    expect(rewritten.parts).toEqual([
      "use ",
      { input: "out" },
      " for ",
      { value: "a; old" },
      "; new",
    ]);
    expect(rewritten.message).toBe("use out for a; old; new");
    expect(
      replaceMessageLayout({ message: "x; old", textMessage: "x; old" }, /; old/g, "; new"),
    ).toEqual({ message: "x; new", textMessage: "x; new" });
  });

  it("keeps the text rendering of an external value", () => {
    const message = errorMessage`bad ${"a\nb"}; old`;
    const rewritten = replaceMessageLayout(message, /; old/g, "; new");
    expect(rewritten.message).toBe("bad a\nb; new");
    expect(rewritten.textMessage).toBe("bad a\\nb; new");
  });
});
