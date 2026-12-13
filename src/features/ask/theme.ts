// ui-exception-file: the off-the-record tint is a one-off violet palette for the chat, not a role colour
import { type Colors, DARK_COLORS, LIGHT_COLORS } from '@/ui';

/** Chat colours, derived from the app tokens. Off the record uses the dark set, so it is obvious at a glance. */
export type ChatTheme = {
  bg: string;
  text: string;
  faint: string;
  /** Secondary text that must stay readable (4.5:1): sources, notes, labels. */
  muted: string;
  userBubble: string;
  userText: string;
  field: string;
  icon: string;
  accent: string;
  danger: string;
  card: string;
  border: string;
};

function chat(c: Colors): ChatTheme {
  return {
    bg: c.bg,
    text: c.text,
    faint: c.faint,
    muted: c.muted,
    userBubble: c.surfaceHigh,
    userText: c.text,
    field: c.surface,
    icon: c.icon,
    accent: c.text,
    danger: c.danger,
    card: c.surface,
    border: c.border,
  };
}

export const LIGHT: ChatTheme = chat(LIGHT_COLORS);
export const DARK: ChatTheme = chat(DARK_COLORS);

/**
 * Off the record: the dark theme with a violet tint on the background, the field and the accent,
 * so it is clear at a glance (like a temporary chat) that this one is not being kept.
 */
export const OFF_RECORD: ChatTheme = {
  ...DARK,
  bg: '#1a1426',
  field: '#2a2140',
  card: '#241c38',
  userBubble: '#3a2d5a',
  border: '#43375f',
  accent: '#c9b6ff',
};
