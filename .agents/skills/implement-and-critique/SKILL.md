---
name: implement-and-critique
description: Implement a function/feature with a fresh-context critic pass before declaring it done. Invoke explicitly via /implement-and-critique for sensitive or non-trivial changes (business logic, security, data model) where a second independent read is worth the token cost. Not for trivial one-liners.
---

# Implement and critique

Invoked directly as `/implement-and-critique <description of the task>`. Orchestrator (this thread) drives two subagent roles in sequence, looping until the critic is clean or the iteration cap is hit.

## Model policy

Both Agent 1 and Agent 2 run on `model: "opus"`. This skill is reserved for complex/sensitive work, so there's no lower-model tier to fall back to.

Note: the API-level `effort` parameter (`low`/`medium`/`high`/`xhigh`/`max`) is not exposed in Claude Code's subagent orchestration — it only applies to direct Anthropic API calls. There is no effort knob to set here; Opus is the whole lever available.

## Workflow

1. **Clarify before implementing.** Before spawning Agent 1, assess the task against CLAUDE.md's risk score (functional ambiguity, multiple valid designs, security/data impact, contract/persistence impact, perf-critical path). If it scores 2+, ask the user up or more to 3 short closed questions via `AskUserQuestion` before proceeding. Don't restate CLAUDE.md's TDD/testing rules in agent prompts — they're already global instructions both subagents inherit; just point at the relevant test command for the changed perimeter.

2. **Agent 1 — Implementer.** Spawn via `Agent` tool, `subagent_type: general-purpose`, `model: "opus"`, `run_in_background: false` (the critic depends on the result). Prompt includes:
   - The clarified scope and acceptance criteria from step 1
   - File paths / existing conventions to follow
   - Explicit instruction: **if a blocking ambiguity or missing business rule shows up mid-implementation, stop and report the question instead of guessing**
   - Instruction to report back: files changed, test command run, pass/fail result, and any open questions

3. **Relay blocking questions, if any.** If Agent 1's final report contains open questions, ask the user via `AskUserQuestion` before continuing. Once answered, resume Agent 1 with the answer (same agent, via `SendMessage` to its id) rather than restarting it.

4. **Agent 2 — Critic.** Spawn a **separate** `Agent` call (fresh context — do not reuse Agent 1's conversation), `model: "opus"`. The prompt must include:
   - Agent 1's final report **verbatim** (what it changed, why, and how it verified it) — the critic reads this alongside the diff, not the diff alone
   - The diff or exact file paths to review (`git diff` for the changed scope)
   - Explicit instruction: do NOT re-read the whole codebase, only the changed files plus immediate call sites
   - Ask for: correctness issues, CLAUDE.md compliance, missed edge cases, security issues — ranked by severity, false positives filtered out
   - No prose — decision-oriented findings only (finding, evidence, severity)

5. **Triage.** Read the critic's findings and decide:
   - No real issues → done, report to user
   - Real issues found → go to step 6
   - Only nitpicks/false positives → note them, done

6. **Fix loop.** Resume Agent 1 with the critic's findings (via `SendMessage`, not a fresh spawn — it already has the implementation context), have it fix and re-run tests, then repeat step 4 on the new diff. Cap at **2 iterations** — if still unresolved, stop and surface the disagreement to the user instead of looping indefinitely.

## Output contract for both agents

Ask each agent to return, not long prose:
- What changed / what was found
- Evidence (file:line, test output)
- Assumptions made
- Open questions / risks

## Guardrails

- Critic agent is read-only review — don't imply Edit/Write access in its prompt.
- Fix-loop cap is 2 rounds, then escalate to the user.
- Skip this skill entirely for changes that score 0-1 on the CLAUDE.md risk scale — a single pass plus your own read is enough.
