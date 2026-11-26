import { errorMessage, type UserMessage } from "@tron-walletcli/plugin-sdk/domain";

// Rewrites authored layout only; external values are kept as they are.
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
  // errorMessage keeps the parts of a nested message, so each value keeps its text rendering.
  const layout = [""];
  const values: unknown[] = [];
  for (const part of message.parts) {
    if (typeof part === "string") {
      layout[layout.length - 1] += part.replace(pattern, replacement);
    } else {
      values.push({ message: "", textMessage: "", parts: [part] });
      layout.push("");
    }
  }
  return errorMessage(Object.assign(layout, { raw: layout }), ...values);
}
