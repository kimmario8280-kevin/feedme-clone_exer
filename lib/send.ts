export type Llm = "ChatGPT" | "Claude";

const NEW_CHAT_URL: Record<Llm, string> = {
  ChatGPT: "https://chatgpt.com/?q=",
  Claude: "https://claude.ai/new?q=",
};

/** Longest new-chat URL we prefill; longer content goes through the clipboard. */
export const MAX_PREFILL_URL_LENGTH = 8000;

export function buildSendText(prompt: string, markdown: string): string {
  const p = prompt.trim();
  return p ? `${p}\n\n${markdown}` : markdown;
}

/** New-chat URL with `text` prefilled, or null when it is too long to prefill. */
export function buildLlmUrl(llm: Llm, text: string): string | null {
  const url = NEW_CHAT_URL[llm] + encodeURIComponent(text);
  return url.length <= MAX_PREFILL_URL_LENGTH ? url : null;
}

export function newChatUrl(llm: Llm): string {
  return NEW_CHAT_URL[llm].replace(/\?q=$/, "");
}

export function toMarkdownFilename(title: string): string {
  const name = title.replace(/[\\/:*?"<>|]/g, "").trim();
  return `${name || "document"}.md`;
}
