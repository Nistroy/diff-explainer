export type Severity = 'info' | 'key' | 'warning'
export type FileStatus = 'added' | 'modified' | 'deleted' | 'renamed'
/** `observed` = the turn was captured but changed no file, so it was not explained. */
export type TurnStatus = 'pending' | 'done' | 'error' | 'observed'
export type LineType = 'add' | 'del' | 'ctx' | 'meta'

export interface ToolAction {
  /** `tool_use_id`, the key that pairs a call with its result. */
  id: string
  tool: string
  input: Record<string, unknown>
  /** Result text, normalised and size-capped. Empty when it never arrived. */
  result: string
  /** Whether the result landed at all; an empty result is not the same as none. */
  settled: boolean
  resultTruncated: boolean
  isError: boolean
  at: string
  /** Wall-clock time the call took, when its result carries a timestamp. */
  durationMs: number | null
  /** True when a subagent issued the call rather than the main loop. */
  sidechain: boolean
  agentType?: string
}

export interface TranscriptUsage {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheCreationTokens: number
  thinkingTokens: number
}

/* -------------------------------------------------------------------------- */
/* Model output                                                                */
/* -------------------------------------------------------------------------- */

export interface Annotation {
  /** Global line number in the numbered diff handed to the model. */
  line: number
  /** Last line, when the annotation covers a contiguous block. */
  through?: number
  note: string
  severity?: Severity
}

export interface GlossaryEntry {
  term: string
  plain: string
}

export interface Diagram {
  title: string
  mermaid: string
}

export interface ExplanationFile {
  path: string
  intent: string
  annotations: Annotation[]
}

export interface Explanation {
  headline: string
  summary: string
  files: ExplanationFile[]
  glossary: GlossaryEntry[]
  diagram?: Diagram | null
  watchOut?: string[]
}

/* -------------------------------------------------------------------------- */
/* Parsed diff                                                                 */
/* -------------------------------------------------------------------------- */

export interface DiffLine {
  n: number
  type: LineType
  text: string
  oldNo: number | null
  newNo: number | null
  /** Set by the renderer when an annotation covers this line. */
  highlight?: boolean
  severity?: Severity
  /** Note rendered directly under this line. */
  noteAfter?: Annotation
}

export interface DiffHunk {
  n: number
  header: string
  context: string
  lines: DiffLine[]
  highlight?: boolean
  severity?: Severity
  noteAfter?: Annotation
}

export interface HeaderLine {
  n: number
  text: string
}

export interface DiffFile {
  path: string | null
  oldPath: string | null
  status: FileStatus
  binary: boolean
  hunks: DiffHunk[]
  headerLines: HeaderLine[]
  /** Filled in by `buildAnnotatedFiles`. */
  intent?: string
  orphanNotes?: Annotation[]
}

export interface DiffStat {
  path: string
  added: number | null
  removed: number | null
}

/* -------------------------------------------------------------------------- */
/* Store records                                                               */
/* -------------------------------------------------------------------------- */

export interface Session {
  id: string
  createdAt: string
  updatedAt: string
  turnCount: number
  cwd?: string
  project?: string
  branch?: string
  title?: string
  /** Tree sha where the last recorded turn ended; baseline fallback. */
  lastTree?: string
  /** Gemini conversation reused across turns and by the side chat. */
  agyConversationId?: string
}

export interface Turn {
  index: number
  createdAt: string
  status: TurnStatus
  userPrompt: string
  assistantMessage?: string
  diff?: string
  stat: DiffStat[]
  branch?: string
  baselineTree?: string
  endTree?: string
  explanation?: Explanation
  explainedAt?: string
  error?: string
  truncated?: boolean
  omittedLines?: number
  durationSeconds?: number
  usage?: Record<string, number>
  /** What the assistant actually did, recovered from the Claude Code transcript. */
  actions?: ToolAction[]
  actionFailures?: number
  /** Real token spend of the Claude Code turn itself, not of the explanation. */
  tokens?: TranscriptUsage
  model?: string
}

export interface PendingTurn {
  at: string
  userPrompt: string
  baselineTree: string
  cwd: string
  branch?: string
  /** Where Claude Code is journalling this session, read back at stop time. */
  transcriptPath?: string
}

export interface ChatMessage {
  at: string
  role: 'user' | 'assistant'
  text: string
  glossary?: GlossaryEntry[]
  turnIndex?: number
  error?: string
}

/* -------------------------------------------------------------------------- */
/* API payloads                                                                */
/* -------------------------------------------------------------------------- */

export interface TurnView {
  index: number
  status: TurnStatus
  createdAt: string
  explainedAt?: string
  userPrompt: string
  /** Claude's closing message for the turn — the third element of its block. */
  assistantMessage?: string
  branch?: string
  stat: DiffStat[]
  error?: string
  truncated?: boolean
  omittedLines?: number
  durationSeconds?: number
  explanation: Omit<Explanation, 'files'> | null
  files: DiffFile[]
  actions: ToolAction[]
  actionFailures: number
  tokens?: TranscriptUsage
  model?: string
}

export interface SessionView {
  session: Session
  turns: TurnView[]
}

/** Text split into plain segments and clickable glossary terms. */
export type GlossSegment =
  | { type: 'text'; text: string }
  | { type: 'term'; text: string; definition: string }
