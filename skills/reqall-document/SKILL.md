---
name: reqall-document
description: Record one meaningful work item in Reqall while the session is still going. Use after a substantive edit, decision or finding — lighter than a full session persist.
---

# Document Work Item

Record work as it happens, without interrupting the user. This is lighter
than the full `reqall-persist` skill: it saves one work item rather than an
entire session.

The Pi extension registers each Reqall operation as a `reqall_<operation>` tool,
so `search` below is `reqall_search`. When Pi's own sign-in is used instead of an
API key, the same tools are named `mcp__reqall__<operation>`. A tool the server
does not support reports that or is missing: use the older-server fallback.

## When to Skip

Do **not** create a record if the tool use was:
- A read-only operation (reading files, searching, listing)
- A trivial or failed command (e.g. `ls`, `pwd`, a no-op edit) — a failed
  command is not completed work, though a useful diagnosis of the failure
  may still merit an `issue` or `info` record
- A test run that produced no new findings
- Successful Git bookkeeping — `git add`/`commit`/`push`/`fetch`/`pull` or
  `gh pr create`/`merge` — for work that is already documented
- A formatting-only change with no semantic impact

Only document **meaningful** work: file creation, substantive edits,
build/deploy commands, database migrations, configuration changes, etc.

## Classification Table

| Work type                          | kind    | status   |
|------------------------------------|---------|----------|
| Bug fix                            | issue   | resolved |
| New bug discovered (not yet fixed) | issue   | open     |
| Completed task                     | todo    | resolved |
| New task identified (not yet done) | todo    | open     |
| Architectural change or decision   | arch    | resolved |
| New or updated specification       | spec    | open     |
| Test scenario added                | test    | open     |
| Progress on a larger task (a step, not a standalone deliverable) | work | active |
| Procedure: the steps for a recurring action (how to release, migrate, add a dependency) | proc | active |
| Durable reference note: fact or convention that fits no other kind | info | active |
| Trivial / no-op                    | --      | skip     |
| Git bookkeeping only (commit, push, PR create/merge) | -- | skip |

Most incremental tool activity is **progress**, not a finished deliverable.
Record it as `work` — and prefer updating the session's existing `work`
record (found via search in step 3) over creating one per tool use. Work
records are ephemeral: SLEEP promotes their durable content and deletes the
log. Use `todo/resolved` only for a discrete task that is genuinely complete.

Write a `proc` record as numbered steps or pseudocode, one action per
record. Search for an existing procedure first and update it instead of
writing a second one; when the work showed a step of an existing procedure
is wrong, correct that record; set one `inactive` when it no longer
applies. When the `kind` enum in the tool schema does not list `proc`
(older server), save the note as `info` instead.

## Title Conventions

Prefix titles to aid scanning:
- Issues: `BUG:`, `TASK:`, `BLOCKER:`
- Specs and decisions: `SPEC:`, `ARCH:`, `API:`, `AUTH:`, `DATA:`, `UI:`
- Features: `FEAT:`, `REFACTOR:`
- Tests: `TEST:`
- Procedures: `PROC:`
- Work logs: `WORK:`

## Automatic redaction

The server replaces values that look like secrets or personal data (API keys,
tokens, private keys, connection strings, card and government id numbers,
email addresses, phone numbers, IP addresses) with a placeholder such as
`[redacted:github_token]` before it saves a record. Any other long
random-looking string (a base64 blob, a generated id or token) becomes
`[redacted:high_entropy]`; file paths are left alone. Nothing is reported when
this happens, and the record is saved and searchable as usual. A placeholder
in a saved record is expected: do not resend or reword the record to get the
value stored. Write records so they make sense without such values.

## Duplicate check

Creating a record (`remember` or `upsert_record` without `id`) never overwrites
another one.
The server compares the new record with those of the same project and kind:

- **Same title and body as an existing record**: that record is returned with
  `action: "deduplicated"`. Its text was not touched, but a `status` you sent
  replaces the one it had, and each of your `links` is tried and reports its own
  result. Treat the record as saved, check the links, and do not send a repeat
  with a status you do not mean.
- **A look-alike exists** (same title, or similar content): the call fails
  with code `duplicate_candidate`. **Nothing was saved and no links were
  applied.** The error lists the candidates (`id`, `title`, `status`,
  `similarity`, `written_by_this_session`, `excerpt`). Decide, then resend:
  - It is the same item (for example a record this session's earlier save just
    wrote): resend with that `id` to update it. Write the body so it keeps
    what the existing record says and adds what is new; call `get_record`
    first when the excerpt is not enough.
  - It is a different item that only shares the topic: resend the same call
    with `allow_duplicate: true`.
  Never stop at the error, and never use `allow_duplicate` just to get past it.

Omit `allow_duplicate` when the tool schema does not list it (older server).

## Steps

1. **Identify the project** — Route by content: account-wide
   preferences/conventions go to `.user`; machine-specific config/fixes go to
   the `.machine/<hostname>/<os-user>` project named in the project policy below; all
   repo-anchored work uses the session's bound `project_name`. Call `reqall_upsert_project` with that name to get
   the `project_id`.

2. **Evaluate the work** — Look at what was changed, decided or found.
   Decide whether this is worth documenting. If trivial, output
   "Nothing to document." and stop.

3. **Look for existing records** — When the server offers `reqall_recall`,
   call it with a short description of the work and the `project_name` to
   find records that may already track this item. It ranks work logs below
   decisions, so to find this session's `work` record pass `kind: "work"`
   and `project_only: true`. Without `project_only` it also returns other
   projects' records.

   When `reqall_recall` is not offered (older server), call `reqall_search`
   instead. When the tool schema lists them (older servers do not), pass
   `include_body: true` with a `max_body_chars` budget so the bodies come
   back with the results. Either way, call `reqall_get_record` only for a
   result with `body_truncated: true` or no `body`.

   If an existing record of this project covers this work, update it in step 4 by passing its
   `id` rather than creating a duplicate.

4. **Save the record** — Call `reqall_remember` (or `reqall_upsert_record` on
   an older server) with:
   - On a create, `project_id` from step 1. When the tool schema lists
     `project_name`, pass the exact project name with it.
   - On an update, `id` and **no** `project_id`: a `project_id` moves the
     record into that project. `project_name` alone is safe, as it only checks
     the record's current project; if it is refused, the record belongs to
     another project, so leave it there and link to it instead.
   - `kind` and `status` from the classification table
   - A short, descriptive `title` with the appropriate prefix
   - A `body` summarizing what was done and why. Include file paths,
     command output, or other details useful for future semantic search.
   - `links` (when the tool schema offers it): the relationships from
     step 5, inline on this same call, so the record and its edges land
     together.

5. **Link** — If step 3 found related records, connect them inline via
   `links` above. Between two records that already exist, or when `links` is
   unavailable, use `reqall_reconcile` with `links` (or `reqall_upsert_link`
   on an older server):
   - A bug fix `implements` a spec
   - A test `tests` an architecture decision
   - A new task is `related` to or `blocks` an existing record
   - A spec is `parent` of sub-specifications
   - A `work` record `implements` the spec/arch it is progressing toward
     (intent recorded by `reqall-intend`), when one exists. Keep it `active`
     while anything is left to do, and say what is left in the body: an
     `active` record does not settle the intent, `reqall-persist` does

6. **Check results** — the record result must be `created`, `updated` or
   `deduplicated`, and every inline link result `created` or `existing`. An `error` link means partial
   persistence: repair with `reqall_reconcile` (or `reqall_upsert_link` on
   an older server) between the existing records; never recreate the record. Confirm with `reqall_list_links`
   when a result was ambiguous.

7. **Summarize** — Output a one-line summary of what was documented,
   naming any link that could not be repaired (or "Nothing to document."
   if skipped). Documenting one item does not reconcile the session:
   `reqall-persist` still runs at the end.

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
