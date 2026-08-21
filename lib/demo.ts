/**
 * A fabricated session, so the page can be seen before a real turn exists.
 *
 * Installing the hooks, restarting Claude Code and waiting for a turn that
 * happens to touch files is a long way to go just to find out what the UI looks
 * like. This builds one plausible session covering every state the page can
 * render — an explained turn, a turn that changed no file, a failed
 * explanation, one still running — plus a side chat.
 *
 * Annotations are anchored by *matching the diff text*, never by hand-counted
 * line numbers: a fixture that mis-anchors a note would advertise the exact
 * failure this tool exists to prevent.
 */

import type { ChatMessage, Session, Turn } from './types.ts'
import type { ToolAction } from './transcript.ts'

export const DEMO_SESSION_ID = 'demo-session'

export interface DemoSession {
  session: Session
  turns: Turn[]
  chat: ChatMessage[]
}

/* -------------------------------------------------------------------------- */
/* Anchoring helpers                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Global 1-based number of the single diff line containing `needle`.
 * Throws when the needle is missing or ambiguous, so a fixture edit that breaks
 * an anchor fails loudly at build time instead of drifting silently.
 */
function lineOf(diff: string, needle: string): number {
  const matches: number[] = []
  diff.split('\n').forEach((text, i) => {
    if (text.includes(needle)) matches.push(i + 1)
  })

  if (!matches.length) throw new Error(`Demo diff has no line containing ${JSON.stringify(needle)}`)
  if (matches.length > 1) {
    throw new Error(`Demo diff line ${JSON.stringify(needle)} is ambiguous (${matches.length} hits)`)
  }
  return matches[0]!
}

const minutesBefore = (base: Date, minutes: number): string =>
  new Date(base.getTime() - minutes * 60_000).toISOString()

let actionCounter = 0

function action(
  tool: string,
  input: Record<string, unknown>,
  result: string,
  extra: Partial<ToolAction> = {},
): ToolAction {
  actionCounter += 1
  return {
    id: `demo-tool-${actionCounter}`,
    tool,
    input,
    result,
    settled: true,
    resultTruncated: false,
    isError: false,
    at: new Date().toISOString(),
    durationMs: 400,
    sidechain: false,
    ...extra,
  }
}

/* -------------------------------------------------------------------------- */
/* Turn 1 — row level security on a table                                      */
/* -------------------------------------------------------------------------- */

const RLS_DIFF = `diff --git a/supabase/migrations/0007_events_rls.sql b/supabase/migrations/0007_events_rls.sql
new file mode 100644
index 0000000..a1b2c3d
--- /dev/null
+++ b/supabase/migrations/0007_events_rls.sql
@@ -0,0 +1,15 @@
+-- An event is readable only by the account that owns it.
+alter table public.events enable row level security;
+
+create policy events_select_own
+  on public.events
+  for select
+  using (auth.uid() = owner_id);
+
+create policy events_insert_own
+  on public.events
+  for insert
+  with check (auth.uid() = owner_id);
+
+create index events_owner_id_idx on public.events (owner_id);
diff --git a/server/api/events/index.get.ts b/server/api/events/index.get.ts
index 4d5e6f7..8a9b0c1 100644
--- a/server/api/events/index.get.ts
+++ b/server/api/events/index.get.ts
@@ -3,11 +3,8 @@ import { serverSupabase } from '../../utils/supabase'
 export default defineEventHandler(async (event) => {
   const client = serverSupabase(event)
   const user = await requireUser(event)
 
-  const { data, error } = await client
-    .from('events')
-    .select('*')
-    .eq('owner_id', user.id)
+  const { data, error } = await client.from('events').select('*')
 
   if (error) throw createError({ statusCode: 500, statusMessage: error.message })
   return data
`

const rlsTurn = (createdAt: string): Turn => ({
  index: 1,
  createdAt,
  status: 'done',
  userPrompt:
    "Active la sécurité par ligne sur la table events pour qu'un compte ne voie que ses propres événements.",
  diff: RLS_DIFF,
  stat: [
    { path: 'supabase/migrations/0007_events_rls.sql', added: 15, removed: 0 },
    { path: 'server/api/events/index.get.ts', added: 1, removed: 4 },
  ],
  branch: 'feat/events-rls',
  explainedAt: createdAt,
  durationSeconds: 21.4,
  model: 'claude-opus-5',
  tokens: {
    inputTokens: 4820,
    outputTokens: 1310,
    cacheReadTokens: 61_400,
    cacheCreationTokens: 8200,
    thinkingTokens: 640,
  },
  actionFailures: 0,
  actions: [
    action('Read', { file_path: 'supabase/migrations/0006_events.sql' }, '42 lignes lues.'),
    action(
      'Bash',
      { command: 'grep -rn "from(\'events\')" server/' },
      "server/api/events/index.get.ts:6\nserver/api/events/[id].get.ts:9",
      { durationMs: 120 },
    ),
    action(
      'Write',
      { file_path: 'supabase/migrations/0007_events_rls.sql' },
      'Fichier créé (15 lignes).',
      { durationMs: 90 },
    ),
    action('Edit', { file_path: 'server/api/events/index.get.ts' }, 'Modification appliquée.', {
      durationMs: 70,
    }),
    action(
      'Bash',
      { command: 'supabase db reset --local' },
      'Applying migration 0007_events_rls.sql… done\nSeeding… done',
      { durationMs: 18_400 },
    ),
  ],
  explanation: {
    headline: 'La base filtre elle-même les événements, le code applicatif ne le fait plus',
    summary:
      "Jusqu'ici, c'était la requête HTTP qui ajoutait « seulement mes événements ». Toute route " +
      'qui oubliait ce filtre exposait tout. La règle est descendue dans la base : Postgres refuse ' +
      "désormais de renvoyer une ligne dont le propriétaire n'est pas la personne connectée, quelle " +
      'que soit la requête.',
    glossary: [
      {
        term: 'row level security',
        plain:
          "Filtre posé sur la table elle-même : Postgres décide ligne par ligne qui a le droit de la voir, avant même que la requête ne s'exécute.",
      },
      {
        term: 'auth.uid()',
        plain:
          "Fonction Supabase qui renvoie l'identifiant de la personne connectée à l'origine de la requête en cours.",
      },
      {
        term: 'policy',
        plain: 'Une règle nommée qui dit quelles lignes une opération donnée (lecture, insertion…) a le droit de toucher.',
      },
      {
        term: 'with check',
        plain: "Même idée que « using », mais appliqué à la ligne qu'on écrit plutôt qu'à celle qu'on lit.",
      },
    ],
    diagram: {
      title: 'Où le filtrage se décide, avant et après',
      mermaid: `flowchart LR
  A[Requête HTTP] --> B[Route Nuxt]
  B --> C{Filtre owner_id ?}
  C -->|avant : dans le code| D[(events)]
  C -->|après : dans la base| E[[policy RLS]]
  E --> D`,
    },
    watchOut: [
      "Une clé de service (service_role) contourne la RLS : les scripts d'administration voient toujours tout.",
      "Les événements déjà créés sans owner_id deviennent invisibles pour tout le monde — à vérifier avant la mise en production.",
    ],
    files: [
      {
        path: 'supabase/migrations/0007_events_rls.sql',
        intent: 'Fait porter la règle de visibilité par la table plutôt que par chaque requête.',
        annotations: [
          {
            line: lineOf(RLS_DIFF, 'enable row level security'),
            note:
              'À partir de cette ligne, la table refuse par défaut de renvoyer la moindre ligne. ' +
              "Sans les règles qui suivent, plus personne ne verrait rien : c'est voulu, on part de zéro.",
            severity: 'key',
          },
          {
            line: lineOf(RLS_DIFF, '+create policy events_select_own'),
            through: lineOf(RLS_DIFF, 'using (auth.uid() = owner_id)'),
            note:
              "Première autorisation : en lecture, une ligne n'est renvoyée que si sa colonne owner_id " +
              "vaut l'identifiant de la personne connectée. Les autres ne sont pas refusées avec une erreur, elles n'existent simplement pas pour elle.",
            severity: 'key',
          },
          {
            line: lineOf(RLS_DIFF, 'with check (auth.uid() = owner_id)'),
            note:
              "Le pendant à l'écriture : on ne peut pas créer un événement au nom de quelqu'un d'autre. " +
              '« with check » regarde la ligne qui va être écrite, là où « using » regardait celle qui allait être lue.',
            severity: 'warning',
          },
          {
            line: lineOf(RLS_DIFF, 'create index events_owner_id_idx'),
            note:
              'Chaque lecture compare maintenant owner_id : sans index, Postgres parcourrait la table entière à chaque appel.',
          },
        ],
      },
      {
        path: 'server/api/events/index.get.ts',
        intent: 'Retire le filtre devenu redondant côté serveur.',
        annotations: [
          {
            line: lineOf(RLS_DIFF, "-    .eq('owner_id', user.id)"),
            note:
              'Ce filtre disparaît parce que la base le fait désormais elle-même. Le laisser ne serait pas faux, ' +
              'mais entretiendrait le doute sur qui, du code ou de la base, garantit la règle.',
            severity: 'info',
          },
        ],
      },
    ],
  },
})

/* -------------------------------------------------------------------------- */
/* Turn 2 — a turn that changed no file at all                                 */
/* -------------------------------------------------------------------------- */

const observedTurn = (createdAt: string): Turn => ({
  index: 2,
  createdAt,
  status: 'observed',
  userPrompt: 'Lance la suite de tests et vérifie que la migration passe sur une base vierge.',
  stat: [],
  branch: 'feat/events-rls',
  model: 'claude-opus-5',
  tokens: {
    inputTokens: 2100,
    outputTokens: 380,
    cacheReadTokens: 74_000,
    cacheCreationTokens: 0,
    thinkingTokens: 0,
  },
  actionFailures: 1,
  actions: [
    action('Bash', { command: 'pnpm test' }, '× test/events.rls.test.ts > un autre compte ne voit rien\n  AssertionError: expected 3 to be 0\n\n Tests  1 failed | 24 passed', {
      isError: true,
      durationMs: 6400,
    }),
    action('Read', { file_path: 'test/events.rls.test.ts' }, '58 lignes lues.'),
    action(
      'Bash',
      { command: 'supabase db reset --local && pnpm test' },
      'Applying migration 0007_events_rls.sql… done\n\n Tests  25 passed (25)',
      { durationMs: 31_200 },
    ),
  ],
})

/* -------------------------------------------------------------------------- */
/* Turn 3 — an explanation that failed                                         */
/* -------------------------------------------------------------------------- */

const SEARCH_DIFF = `diff --git a/app/composables/useEventSearch.ts b/app/composables/useEventSearch.ts
index 1122334..5566778 100644
--- a/app/composables/useEventSearch.ts
+++ b/app/composables/useEventSearch.ts
@@ -1,12 +1,22 @@
-export function useEventSearch(events: Ref<Event[]>) {
-  const query = ref('')
+const fold = (text: string) =>
+  text.normalize('NFD').replace(/\\p{Diacritic}/gu, '').toLowerCase()
 
-  const results = computed(() =>
-    events.value.filter((e) => e.title.includes(query.value)),
-  )
+export function useEventSearch(events: Ref<Event[]>) {
+  const query = ref('')
+  const debounced = refDebounced(query, 200)
+
+  const index = computed(() => events.value.map((e) => [fold(e.title), e] as const))
+
+  const results = computed(() => {
+    const needle = fold(debounced.value)
+    if (!needle) return events.value
+    return index.value.filter(([title]) => title.includes(needle)).map(([, e]) => e)
+  })
 
   return { query, results }
 }
`

const errorTurn = (createdAt: string): Turn => ({
  index: 3,
  createdAt,
  status: 'error',
  userPrompt: "La recherche ignore les accents et rame dès qu'on tape vite. Corrige.",
  diff: SEARCH_DIFF,
  stat: [{ path: 'app/composables/useEventSearch.ts', added: 15, removed: 5 }],
  branch: 'feat/events-rls',
  error: 'agy exited with code 1: quota exceeded for the current window',
  model: 'claude-opus-5',
  actionFailures: 0,
  actions: [
    action('Edit', { file_path: 'app/composables/useEventSearch.ts' }, 'Modification appliquée.'),
    action('Bash', { command: 'pnpm typecheck' }, 'Aucune erreur.', { durationMs: 4100 }),
  ],
})

/* -------------------------------------------------------------------------- */
/* Turn 4 — still being explained                                              */
/* -------------------------------------------------------------------------- */

const pendingTurn = (createdAt: string): Turn => ({
  index: 4,
  createdAt,
  status: 'pending',
  userPrompt: 'Ajoute un cache court sur la liste des événements.',
  diff: `diff --git a/server/api/events/index.get.ts b/server/api/events/index.get.ts
index 8a9b0c1..c2d3e4f 100644
--- a/server/api/events/index.get.ts
+++ b/server/api/events/index.get.ts
@@ -1,4 +1,6 @@
+import { defineCachedEventHandler } from '#imports'
+
 export default defineEventHandler(async (event) => {
   const client = serverSupabase(event)
`,
  stat: [{ path: 'server/api/events/index.get.ts', added: 2, removed: 0 }],
  branch: 'feat/events-rls',
  actionFailures: 0,
  actions: [action('Edit', { file_path: 'server/api/events/index.get.ts' }, 'Modification appliquée.')],
})

/* -------------------------------------------------------------------------- */
/* Side chat                                                                   */
/* -------------------------------------------------------------------------- */

function demoChat(base: Date): ChatMessage[] {
  return [
    {
      at: minutesBefore(base, 26),
      role: 'user',
      turnIndex: 1,
      text: "Si j'oublie la policy d'insertion, qu'est-ce qui se passe concrètement ?",
    },
    {
      at: minutesBefore(base, 25),
      role: 'assistant',
      turnIndex: 1,
      text:
        "Rien ne s'insère plus du tout.\n\n" +
        "Dès que `enable row level security` est posé, **tout est refusé par défaut** : une opération sans policy correspondante n'est pas partiellement autorisée, elle est bloquée.\n\n" +
        '- lecture sans policy → la table paraît vide\n' +
        "- insertion sans policy → erreur `new row violates row-level security policy`\n\n" +
        "C'est pourquoi les deux policies arrivent dans la même migration :\n\n" +
        '```sql\ncreate policy events_insert_own\n  on public.events\n  for insert\n  with check (auth.uid() = owner_id);\n```',
      glossary: [
        {
          term: 'policy',
          plain: 'Règle nommée qui autorise une opération sur les lignes qui satisfont sa condition.',
        },
      ],
    },
    {
      at: minutesBefore(base, 12),
      role: 'user',
      turnIndex: 1,
      text: "Et l'index, il sert vraiment ou c'est du zèle ?",
    },
    {
      at: minutesBefore(base, 11),
      role: 'assistant',
      turnIndex: 1,
      text:
        "Il sert. La condition `auth.uid() = owner_id` est évaluée **sur chaque ligne candidate**, à chaque requête.\n\n" +
        "Sans index sur `owner_id`, Postgres lit la table entière pour n'en garder que quelques lignes : le coût grandit avec le nombre total d'événements, pas avec le nombre des vôtres.",
    },
  ]
}

/* -------------------------------------------------------------------------- */
/* Assembly                                                                    */
/* -------------------------------------------------------------------------- */

/** Builds the whole fixture. `now` is injectable so tests stay deterministic. */
export function buildDemoSession(now: Date = new Date()): DemoSession {
  actionCounter = 0

  const turns = [
    rlsTurn(minutesBefore(now, 34)),
    observedTurn(minutesBefore(now, 22)),
    errorTurn(minutesBefore(now, 9)),
    pendingTurn(minutesBefore(now, 1)),
  ]

  const session: Session = {
    id: DEMO_SESSION_ID,
    createdAt: minutesBefore(now, 35),
    updatedAt: minutesBefore(now, 1),
    turnCount: turns.length,
    cwd: '/home/exemple/code/atelier',
    project: 'atelier (démo)',
    branch: 'feat/events-rls',
    title: 'Démo — sécurité par ligne sur les événements',
  }

  return { session, turns, chat: demoChat(now) }
}
