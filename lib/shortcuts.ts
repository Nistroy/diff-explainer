/**
 * The keyboard map, and the single rule that decides whether a key press is
 * meant for the page or for whatever the user is typing into.
 *
 * Both the dispatcher and the help panel read `SHORTCUTS`, so the panel cannot
 * document a binding that does not exist — a test asserts the two agree.
 *
 * No modifiers anywhere: every browser and OS combination keeps working, and a
 * single unmodified key is the whole gesture. That rules out digits and
 * brackets, which need Shift or AltGr on an AZERTY keyboard — the bindings are
 * letters, laid out spatially: `j`/`k` walk the vertical list of files, `h`/`l`
 * walk the horizontal strip of changes.
 */

export type ShortcutAction =
  | "file-next"
  | "file-prev"
  | "note-next"
  | "note-prev"
  | "turn-next"
  | "turn-prev"
  | "tab-toggle"
  | "toggle-mode"
  | "toggle-chat"
  | "focus-chat"
  | "help"
  | "escape";

export interface Shortcut {
  action: ShortcutAction;
  /** Every key that triggers it; the first is the one the help panel shows. */
  keys: string[];
  label: string;
  group: string;
}

export const SHORTCUTS: Shortcut[] = [
  {
    action: "file-next",
    keys: ["k"],
    label: "Fichier suivant",
    group: "Naviguer",
  },
  {
    action: "file-prev",
    keys: ["j"],
    label: "Fichier précédent",
    group: "Naviguer",
  },
  {
    action: "turn-next",
    keys: ["l"],
    label: "Changement suivant",
    group: "Naviguer",
  },
  {
    action: "turn-prev",
    keys: ["h"],
    label: "Changement précédent",
    group: "Naviguer",
  },

  {
    action: "note-next",
    keys: ["n"],
    label: "Explication suivante",
    group: "Explications",
  },
  {
    action: "note-prev",
    keys: ["p"],
    label: "Explication précédente",
    group: "Explications",
  },

  {
    action: "tab-toggle",
    keys: ["t"],
    label: "Changer d'onglet",
    group: "Affichage",
  },
  {
    action: "toggle-mode",
    keys: ["s"],
    label: "Côte à côte / ligne par ligne",
    group: "Affichage",
  },
  {
    action: "toggle-chat",
    keys: ["c"],
    label: "Afficher ou masquer le chat",
    group: "Affichage",
  },

  {
    action: "focus-chat",
    keys: ["/"],
    label: "Écrire une question",
    group: "Questions",
  },
  {
    action: "help",
    keys: ["?"],
    label: "Afficher les raccourcis",
    group: "Questions",
  },
  {
    action: "escape",
    keys: ["Escape"],
    label: "Fermer / quitter le champ",
    group: "Questions",
  },
];

const BY_KEY = new Map<string, ShortcutAction>(
  SHORTCUTS.flatMap((shortcut) =>
    shortcut.keys.map((key) => [key, shortcut.action] as const),
  ),
);

/** Elements whose whole purpose is to swallow keystrokes. */
const TYPING_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/** The shape of a `KeyboardEvent`, reduced to what the decision needs. */
export interface KeyContext {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  /** `event.target.tagName`, upper-case as the DOM reports it. */
  tagName?: string;
  isContentEditable?: boolean;
}

/**
 * The action a key press should trigger, or `null` when it should be left to
 * the browser or to the field being typed into.
 *
 * Escape is the one binding that survives a text field: it is how a reader gets
 * back out of the chat box.
 */
export function resolveShortcut(context: KeyContext): ShortcutAction | null {
  if (context.ctrlKey || context.metaKey || context.altKey) return null;

  const action = BY_KEY.get(context.key);
  if (!action) return null;

  const typing =
    context.isContentEditable === true ||
    TYPING_TAGS.has(String(context.tagName ?? "").toUpperCase());

  if (typing && action !== "escape") return null;
  return action;
}
