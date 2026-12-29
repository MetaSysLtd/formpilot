// MASTER COPY: metasys-brain/tools/site-chat. Never edit it inside a website; run sync.mjs instead.
export interface ChatItem {
  id: string;
  /** The question, as a visitor would ask it. */
  q: string;
  /** Shorter button text, when the question is long. */
  short?: string;
  a: string;
  /** Other ways people ask it. Short phrases. */
  keys?: string[];
  links?: { label: string; href: string }[];
  /** The contact button's text under this answer, when a closer one fits: "Get a rate for my truck". */
  cta?: string;
  /** Ids offered after this answer. */
  next?: string[];
}
export interface ChatField {
  id: "name" | "email" | "phone" | "company" | "message";
  required?: boolean;
  label?: string;
  min?: number;
}
export interface ChatConfig {
  id: string;
  name: string;
  greeting: string;
  /** The small line under the name. */
  tagline?: string;
  button?: string;
  talk?: string;
  /** A call button, only when the site has a sales number: { label: "Call sales", href: "tel:+1..." }. */
  call?: { label: string; href: string };
  noAnswer?: string;
  privacyUrl: string;
  accent: string;
  onAccent?: string;
  link?: string;
  linkDark?: string;
  darkWhen?: string;
  z?: number;
  zPanel?: number;
  start: string[];
  pages?: { path: string; start: string[] }[];
  hiddenOn?: string[];
  onlyOn?: string[];
  hiddenWhen?: string;
  above?: string[];
  avoid?: string[];
  watchAll?: boolean;
  items: ChatItem[];
  lead?: {
    intro: string;
    fields: ChatField[];
    either?: boolean;
    consent?: string;
    sms?: string;
    button?: string;
    success: string;
  };
  contact?: { href: string; text?: string; fallback?: string };
}
export interface ChatLead {
  name?: string;
  email?: string;
  phone?: string;
  company?: string;
  message?: string;
  consent: boolean;
  sms: boolean;
  /** Filled in only by bots. */
  trap: string;
  startedAt: number;
  page: string;
  questions: string[];
}
export interface ChatHooks {
  send?(lead: ChatLead): Promise<{ ok: boolean; error?: string }>;
  track?(name: string, id?: string): void;
}
export function mountSiteChat(config: ChatConfig, hooks?: ChatHooks): {
  open(): void;
  close(): void;
  setPath(path: string): void;
  destroy(): void;
};
