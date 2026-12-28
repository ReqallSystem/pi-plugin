---
name: reqall-dream
description: Sample a diverse cross-section of project memory and save practical improvements, counterfactuals and speculative leaps as dream records. Use when the user asks to dream on a project.
disable-model-invocation: true
---

# Dream — Generative Memory Review

Review a diverse cross-section of this project's memory and generate 3–6
proposals spanning practical improvements, counterfactual end-states, and wild,
almost-hallucinatory leaps. Dreams are saved as `dream` records (excluded from
normal search, recall, and listing by default) and later reviewed in SLEEP.

The Pi extension registers each Reqall operation as a `reqall_<operation>` tool,
so `search` below is `reqall_search`. When Pi's own sign-in is used instead of an
API key, the same tools are named `mcp__reqall__<operation>`. A tool the server
does not support reports that or is missing: use the older-server fallback.

## Automatic redaction

The server replaces values that look like secrets or personal data (API keys,
tokens, private keys, connection strings, card and government id numbers,
email addresses, phone numbers, IP addresses) with a placeholder such as
`[redacted:github_token]` before it saves a record. Any other long
random-looking string (a base64 blob, a generated id or token) becomes
`[redacted:high_entropy]`; file paths are left alone. A placeholder in a saved
record is expected: do not resend or reword the record to get the value stored.

## Steps

1. **Sample the project** — Resolve the exact `project_name` using the Project
   identity policy above. Call `reqall_dream_sample` with `project_name`, plus
   `prompt` if the user supplied a seed topic or question, and
   `include_other_projects: true` **only** if the user explicitly asked for
   cross-project wildcards (default is `false`, and the server skips it on
   shared or public targets). Do **not** call `upsert_project` first —
   `dream_sample` resolves without creating a project. If `reqall_dream_sample`
   is not offered, the server is older: say so and stop. Do not rebuild a
   sample from `list_records`.

2. **Check minimum memory** — If `stats.project_record_count < 3`, say there
   isn't enough project memory to dream on yet and stop.

3. **Inspect the sample and verify truncated sources** — Read every sampled
   record, its `sample_reason`, its 1-hop `links`, and `existing_dreams`. Avoid
   repeating anything already in `existing_dreams` or tracked as a linked
   `todo` or `issue`. **Before claiming a contradiction, proposing an edit, or
   citing details from a shortened excerpt on any record with
   `body_truncated: true`, call `reqall_get_record` on it first.**

4. **Generate 3–6 dreams across two tiers**:
   - **Practical (`DREAM:` prefix, 2–4 records):**
     - Stale or contradicting memory: a live `arch` or `spec` conflicting with
       an open `issue` or newer `proc`, with a concrete proposed update.
     - Counterfactual end-state: simulate *"what does the system look or behave
       like once this `todo` or `issue` is resolved?"* and name the follow-on
       simplification or capability.
     - Missing synthesis: an `orphan` + `hub`, or `proc` + `spec`, that imply a
       cleaner abstraction or missing invariant.
   - **Speculative / liminal (`WILD:` prefix, 1–2 records):**
     - Assumption inversion: invert a core assumption in a sampled `arch`/`spec`.
     - Unexpected collision: fuse two unrelated sampled records (or a
       `cross_project` wildcard) into a novel feature or architecture jump.
     - Constraint removal: imagine the biggest recurring bottleneck in the
       sample vanished — what would you build instead?
     - Even wild dreams must cite the exact sampled record IDs that sparked
       them and state *what would have to be true* for the idea to work.

5. **Save or display** — Check `project.can_write`:
   - If `project.can_write` is `true`: auto-save each dream via
     `reqall_remember` (or `reqall_upsert_record` on an older server) with `project_id: project.id` (when the tool schema
     lists `project_name`, pass the exact project name with it; on updates
     `project_name` only checks the record's current project), `kind: "dream"`,
     `status: "open"`, `title` (`DREAM: ...` or `WILD: ...`), a concise
     structured `body` (`Sparked by`, `Proposal`, `Why it matters`, and for
     `WILD:` `What would have to be true`), inline `links` using
     `relationship: "related"` to each inspiring record with `linkable: true`
     (cite any non-linkable inspirations in the body text instead), and
     `session_id` when the schema lists it.
   - **Duplicate handling for dreams:** if the save returns
     `action: "deduplicated"`, treat it as already saved. If it fails with code
     `duplicate_candidate`, **skip saving that dream** (do **not** pass
     `allow_duplicate: true` and do not overwrite the existing dream) and note
     which existing record it matched.
   - **Check inline link results:** every inline link reports `created`,
     `existing`, or `error`. Repair an `error` with `reqall_upsert_link` (never
     by creating the record again) and report any unresolved error.
   - If `project.can_write` is `false`: present the dreams directly in your
     reply without saving them and note that the project is
     read-only (or writes are disabled).

6. **Report** — Summarize sampled counts (by `sample_reason`, seed prompt if
   used, and whether cross-project wildcards were skipped), list every saved
   (or displayed) dream with its ID, tier, title, and inspiring source IDs, and
   note any skipped duplicates or link errors.

## Guardrails

- **Never mutate non-`dream` records during `dream`.** Propose updates as
  `dream` records linked `related` to the target.
- **Only use `related` links** from a `dream` (the server rejects `implements`,
  `tests`, `blocks`, and `parent` on dreams).
- **Never pull private material into a shared or public project.** Cross-project
  wildcards are off by default and never used on shared/public targets.
- **No fabricated record IDs.** Cite only IDs returned by `dream_sample` or
  verified via `get_record`.

## When Reqall is unavailable

If the tools are missing or calls fail, do not retry in a loop. Carry on with
the user's task and say that memory was not read or written.

## Write attribution

The extension's `reqall_*` tools add this session's label (`pi:…`) to every write
whose schema accepts one. Do not pass `session_id` to them: a value you supply is
replaced. Tools named `mcp__reqall__*` come straight from Pi's own connection and
add nothing: pass the label from the injected Reqall context as `session_id` on
every write whose schema lists that argument. The label only shows where a write
came from. It grants nothing.

## Project binding (portable policy)

Use the exact effective project supplied by the Pi extension throughout recall,
work, persistence, and verification; do not independently rediscover a different
name. Deliberate operation arguments (including a SLEEP project ID/name or
`reqall_project_context.project_name`) affect only that operation. `.user` is an
intentional account-wide preferences target, not an automatic fallback.

Pi freezes the effective binding for each context-bound run. Labelled ordinary
user input becomes a pending selection and takes effect at the next non-generated
`before_agent_start`, never during active tools or their persistence followup.
Streaming followups/steering consumed inside the existing agent loop keep its
binding until that next context boundary. The latest pending label wins.
Applied selections are stored in Pi custom session entries and restored from the
active branch on startup/resume/reload/fork; a new session starts without one.
Unapplied pending input is not persisted. Arguments to any bundled
`/skill:reqall-*` invocation (for example `/skill:reqall-sleep project_name=.user`)
are operation-specific and never select the session project. Supply a label in
ordinary user input to change the session selection instead.

Without a supplied binding, use this ordered chain:
1. Nonempty trimmed `REQALL_PROJECT_NAME` (environment wins; Pi adds no project settings).
2. Actual network Git `origin`: HTTP(S), SSH, Git or SCP-style. Remove trailing
   slashes and terminal `.git`; retain the final two path segments, including for
   nested namespaces. Local paths and `file:` remotes fall through.
3. Explicit user `project_name` or `project` label using `:` or `=`, with unquoted,
   single-, double-, or backtick-quoted value, or the retained session selection.
   Strip sentence punctuation only from unquoted values. Never infer from arbitrary
   slash tokens, URLs, incidental paths, or synthetic reports/quoted examples.
4. Nearest valid ancestor `.reqall.yml`, then `.reqall.yaml` identity.
5. Nearest valid package identity: `package.json`, `go.mod`, then `Cargo.toml`
   at each directory before searching its parent.
6. Exact POSIX-style cwd-relative path within a known workspace root.
7. `.machine/<short-lower-hostname>/<os-user>` (OS account, not `USER`/`USERNAME`).
   `REQALL_MACHINE_NAME` replaces the whole host segment, sanitized/lowercased
   while retaining deliberate dots. Never use an unconstrained cwd basename.

Explicit manual names preserve historical identifiers apart from outer whitespace;
never migrate records during discovery. Automatic metadata uses ASCII letters,
digits, `_`, `-`, `.` in slash-separated segments. Reject absolute POSIX, drive,
UNC, backslash, tilde, empty, `.` and `..` segments before normalization; do not
strip leading separators. Intentional `src` and `work` names are valid.

Read only regular UTF-8 metadata files up to 64 KiB; skip unreadable, oversized,
malformed, unsupported, and non-string values. YAML supports top-level string
`project` (preferred) or `name`, matching single/double quotes and trailing
comments; reject ambiguous duplicate keys, malformed quotes, plain boolean/null/
numeric values, nested mappings, aliases and multiline scalars. `package.json`
requires a string `name`; remove one leading `@` only for a valid npm scoped name.
`go.mod` preserves the full declared module including domain/nested path/version;
leading comments and empty files are safe. Cargo reads a simple quoted `name`
inside `[package]`, not `[[bin]]` or dependencies; this is not full TOML parsing.

Search nearest valid ancestors up to the containing workspace root inclusive, or
filesystem root if none is known. `REQALL_WORKSPACE_ROOT` comes from process env
(relative to cwd; `~/` expands home), otherwise use the nearest regular ancestor
`.reqall-workspace` marker. Resolve real paths before containment checks so symlinks
cannot escape. An invalid/non-containing explicit root must not silently use a
marker. Cwd equal to root has no relative identity. Preserve every relative
segment, including `src`/`work`; a rootless plain directory uses machine memory.
