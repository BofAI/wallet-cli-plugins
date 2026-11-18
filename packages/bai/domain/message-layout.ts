import { errorMessage, type UserMessage } from "@tron-walletcli/plugin-sdk/domain";

// Rewrites authored layout only; external values and references are kept as they are.
export function replaceMessageLayout(
  message: UserMessage,
  pattern: RegExp,
  replacement: string,
): UserMessage {
  if (message.parts === undefined || message.parts.length === 0) {
    return {
      message: message.message.replace(pattern, replacement),
      textMessage: message.textMessage.replace(pattern, replacement),
    };
  }
  // errorMessage keeps references, and the parts of a nested message, as they are.
  const layout = [""];
  const values: unknown[] = [];
  for (const part of message.parts) {
    if (typeof part === "string") {
      layout[layout.length - 1] += part.replace(pattern, replacement);
    } else {
      values.push("value" in part ? { message: "", textMessage: "", parts: [part] } : part);
      layout.push("");
    }
  }
  return errorMessage(Object.assign(layout, { raw: layout }), ...values);
}
