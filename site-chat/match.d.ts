// MASTER COPY: metasys-brain/tools/site-chat. Never edit it inside a website; run sync.mjs instead.
import type { ChatConfig, ChatItem } from "./site-chat.js";
export type ChatMatch =
  | { kind: "answer"; item: ChatItem }
  | { kind: "maybe"; items: ChatItem[] }
  | { kind: "none" | "human" | "bot" | "hello" | "thanks" };
export function words(text: string): string[];
export function createMatcher(items: ChatItem[]): (text: string) => ChatMatch;
export function checkConfig(config: ChatConfig): string[];
