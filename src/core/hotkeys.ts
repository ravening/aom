/**
 * Configurable hotkeys. Every action has a default key; the player can rebind
 * each one in the hotkey settings, and the bindings persist in localStorage.
 */
export type HotkeyAction =
  | "idleWorker"
  | "idleSoldier"
  | "chat"
  | "pause"
  | "score"
  | "delete"
  | "groupAssign"
  | "groupRecall";

export const HOTKEY_ACTIONS: readonly { action: HotkeyAction; label: string; defaultKey: string }[] = [
  { action: "idleWorker", label: "Next idle worker", defaultKey: "h" },
  { action: "idleSoldier", label: "Next idle soldier", defaultKey: "." },
  { action: "chat", label: "Open chat / cheats", defaultKey: "Enter" },
  { action: "pause", label: "Pause menu", defaultKey: "Escape" },
  { action: "score", label: "Score and objectives", defaultKey: "Tab" },
  { action: "delete", label: "Delete selection", defaultKey: "Delete" },
  { action: "groupAssign", label: "Assign control group (Ctrl + 1-9)", defaultKey: "ctrl+digit" },
  { action: "groupRecall", label: "Recall control group (1-9)", defaultKey: "digit" },
];

const STORAGE_KEY = "pantheon-clash.hotkeys";

export class HotkeyMap {
  private readonly bindings = new Map<HotkeyAction, string>();

  constructor() {
    for (const { action, defaultKey } of HOTKEY_ACTIONS) this.bindings.set(action, defaultKey);
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, string>;
        for (const { action } of HOTKEY_ACTIONS) {
          if (parsed[action]) this.bindings.set(action, parsed[action]!);
        }
      }
    } catch {
      // A broken saved map falls back to the defaults.
    }
  }

  keyOf(action: HotkeyAction): string {
    return this.bindings.get(action) ?? HOTKEY_ACTIONS.find((a) => a.action === action)!.defaultKey;
  }

  /** True when the event matches this action's key (digits match 1-9 for group actions). */
  matches(action: HotkeyAction, event: KeyboardEvent): boolean {
    const key = this.keyOf(action).toLowerCase();
    if (action === "groupAssign" || action === "groupRecall") {
      const digit = event.key >= "1" && event.key <= "9" ? event.key : null;
      if (!digit) return false;
      return action === "groupAssign" ? event.ctrlKey || event.metaKey : !event.ctrlKey && !event.metaKey;
    }
    if (key === "enter") return event.key === "Enter";
    if (key === "escape") return event.key === "Escape";
    if (key === "tab") return event.key === "Tab";
    if (key === "delete") return event.key === "Delete" || event.key === "Backspace";
    return event.key.toLowerCase() === key;
  }

  /** The digit for a group hotkey event, or null. */
  groupDigit(event: KeyboardEvent): number | null {
    if (event.key < "1" || event.key > "9") return null;
    return Number(event.key);
  }

  set(action: HotkeyAction, key: string): void {
    this.bindings.set(action, key.toLowerCase());
    const out: Record<string, string> = {};
    for (const { action: a } of HOTKEY_ACTIONS) out[a] = this.bindings.get(a)!;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
  }

  /** All bindings as rows for the settings panel. */
  rows(): { action: HotkeyAction; label: string; key: string }[] {
    return HOTKEY_ACTIONS.map(({ action, label }) => ({ action, label, key: this.keyOf(action) }));
  }
}
