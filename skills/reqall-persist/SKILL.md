---
name: reqall-persist
description: Save everything this session did, decided and discovered to Reqall, and reconcile it against recorded intent. Use before ending a non-trivial turn or when the user asks to save session memory.
---

# Persist Work

Classify the work completed in this session and save it to the Reqall
knowledgebase. Create one record per distinct work item — sessions often
produce multiple artifacts worth tracking.

The Pi extension registers each Reqall operation as a `reqall_<operation>` tool,
so `search` below is `reqall_search`. When Pi's own sign-in is used instead of an
API key, the same tools are named `mcp__reqall__<operation>`. A tool the server
does not support reports that or is missing: use the older-server fallback.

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
| Session progress log: what was done, in what order, against which intent | work | resolved (or `active` if the task continues next session) |
| Procedure: the steps for a recurring action (how to release, migrate, add a dependency) | proc | active |
| Durable reference note: fact or convention that fits no other kind | info | active |
| Trivial / Q&A / unclassifiable     | --      | skip     |
| Git bookkeeping only (`git add`/`commit`/`push`, `gh pr create`/`merge`) | -- | skip |

Prefer **one `work` record per session** over a pile of `todo/resolved`
records for finished steps. Work records are ephemeral: SLEEP later promotes
their durable content into spec/arch/info/proc records and deletes the log, so
they are the right place for "what happened" narrative. Reserve `todo` for
things still to do and `issue` for bugs.

Write a `proc` record as numbered steps or pseudocode, one action per
record. Search for an existing procedure first and update it instead of
writing a second one; when the work showed a step of an existing procedure
is wrong, correct that record; set one `inactive` when it no longer
applies. When the `kind` enum in the tool schema does not list `proc`
(older server), save the note as `info` instead.

## Title Conventions

Prefix titles to aid scanning:
- Issues and tasks: `BUG:`, `TASK:`, `BLOCKER:`
- Features: `FEAT:`, `REFACTOR:`
- Specs and decisions: `SPEC:`, `ARCH:`, `API:`, `AUTH:`, `DATA:`, `UI:`
- Tests: `TEST:`
- Work logs: `WORK:`
- Procedures: `PROC:`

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

1. **Identify the project** — Use the project policy below, preserving
   an explicit operation argument or binding supplied by the host. Call
   `reqall_upsert_project` with that exact name to get the `project_id`.

   **Routing:** account-wide preferences, conventions, and general knowledge go
   to the `.user` project; machine-specific configuration, environment fixes,
   and system wrangling go to the machine project
   `.machine/<hostname>/<os-user>` (see the project policy
   below). Repo-anchored work stays in the repo project — when in doubt,
   prefer the repo project.

   A session can have items for more than one of these. Treat each destination
   as its own project below: call `reqall_upsert_project` for it, and use that
   name and `project_id` for the search, the write, the `reconcile` call and
   the final check of its items. Never write an item with another's id.

2. **Analyze the session** — Review the conversation to identify all
   distinct work items. Scan each category explicitly:
   - Files created or modified
   - Bugs fixed or discovered
   - Architectural or design decisions made
   - Specs written, changed, or discussed
   - Tests added or updated
   - Tasks identified for future work
   - Procedures worked out, corrected, or found to be obsolete (how a
     recurring action is done), even when no code changed
   - Work, plans and findings produced by delegated agents. When one reports that
     it saved a record, read the record back rather than trusting the report

   A session may produce multiple records, e.g. a bug fix
   (issue/resolved), a new spec (spec/open), and a follow-up task
   (todo/open).

3. **Create or update records** — First look for a record that already
   covers each item: you may already know the records this session wrote;
   otherwise call `reqall_recall` with the item's description, `project_name`
   and `project_only: true` (`reqall_search` on an older server). Update a
   match by its `id`; create only when there is none.

   For each non-trivial work item, call
   `reqall_remember` (or `reqall_upsert_record` on an older server) with:
   - On a create, the `project_id` of the item's destination. When the tool schema lists
     `project_name`, pass the exact project name with it.
   - On an update, `id` and **no** `project_id`: a `project_id` moves the
     record into that project. `project_name` alone is safe, as it only checks
     the record's current project; if it is refused, the record belongs to
     another project, so leave it there and link to it instead.
   - `kind` and `status` from the classification table
   - A short, descriptive `title` with the appropriate prefix
   - A `body` summarizing what was done, why, and any relevant context.
     Include enough detail for semantic search to find this later.
   - `links` (when the tool schema offers it): the record's relationships
     from steps 4 and 5, inline — e.g. the `work` record with
     `{target_id: <spec>, relationship: "implements"}`, a gap `todo` with
     `{target_id: <spec>, relationship: "blocks"}`. One call, no separate
     link call to forget. Each inline link succeeds or fails on its own
     and the result lists which.

4. **Reconcile intent** — The save request may list "Intent
   still to reconcile". Treat any other spec/arch you know was agreed the same way. For each
   spec/arch record written or agreed this session:
   - Call `reqall_get_record` if you need its acceptance criteria. Do not
     resolve intent whose acceptance criteria are unverified, and never
     mark a spec resolved as a substitute for the `implements` link.
   - **Fulfilled** by the session's work → the `work` record `implements`
     the intent record (inline `links` on its own write, or
     `reqall_reconcile` when both records already exist), and set the `work` record `status: "resolved"`.
     Leave the spec itself `open` unless the user treats specs as tickets
     to close.
   - **Partly or not fulfilled** → create a `todo`/`open` naming the gap
     (what remains, why it was deferred) with an inline link that `blocks`
     the intent record. Keep the `work` record `active`.
   - **Superseded** (the agreed approach changed mid-session) → update the
     intent record's body to the approach actually taken, and note the
     change in the `work` record. Do not leave a stale spec behind.

   When links are missing between records that already exist, or statuses
   need to change, and the server offers `reqall_reconcile`, make **one**
   call with the `project_id`, the `links`
   (`{source_id, target_id, relationship}`) and the `status_updates`
   (`{id, status}`), at most 20 of each. It applies them and returns the
   project's link gaps as they stand afterwards. Read every entry of
   `links_applied` and `status_updates_applied`: each can fail on its own.
   Status updates reach only records in that project. Act on a gap only when
   it concerns this session's records; the rest is for `reqall-check`.
   On an older server use `reqall_upsert_link` and `reqall_upsert_record`.

5. **Create links** — For each other meaningful relationship between
   records: inline via `links` on the record's own write, or in the
   `reqall_reconcile` call above (`reqall_upsert_link` on an older server)
   between two records that already exist:
   - A bug fix `implements` a spec
   - A test `tests` an architecture decision
   - A new task is `related` to or `blocks` an existing record
   - A spec is `parent` of sub-specifications

   Use `reqall_recall` to find existing records worth linking to; it returns
   their bodies and current links. When it is not offered (older server), use
   `reqall_search`. When the tool schema lists them (older servers do not), pass `include_body: true`
   with a `max_body_chars` budget so the bodies come back with the results;
   call `reqall_get_record` only for a result with `body_truncated: true`
   or no `body`.

6. **Summarize** — Tell the user what was persisted: records
   created/updated, links established, intent fulfilled or blocked.

7. **Verify** — Call `reqall_list_records` with the `project_id` to
   review the records just created or updated, and `reqall_list_links` on
   the work record when any link result was not `created` /
   `existing`. Cross-check against the work items identified in step 2. If
   anything was missed, create it now. Say
   something was saved only when its write and links are confirmed; report
   anything that failed as not saved.

## Inline links and verification

Pass `links` on `remember` or `upsert_record` (at most 20). Each entry names
`target_id`, `relationship`, and, when it matters, `target_table` (`records` or
`projects`) and `direction` (`outgoing`: this record → target, the default;
`incoming`: target → this record). Use `implements` for outcome → intent,
`tests` for evidence → subject, `blocks` for blocker → blocked item, and
`parent` / `related` only when justified. `remember` and `reconcile` also
accept the inverse labels `implemented_by`, `tested_by`, `blocked_by`,
`contains` and `part_of`; an inverse label already sets the direction, so leave
`direction` out. The result reports the link as stored: `implemented_by` comes
back as `implements` with `direction: "incoming"`.

Check the record result **and every per-link result**: `action: created` or
`existing` succeeds; `error`, a missing entry, or a count mismatch is partial
persistence even though the record saved. Repair a missing link with
`reqall_reconcile`, or `reqall_upsert_link` on an older server (reverse the
endpoints for an incoming link) — never
recreate a record that already saved. When in doubt, read back the record
with `reqall_get_record` and its edges with `reqall_list_links` before
reporting success. Report remaining failures rather than treating a
successful transport response as persistence.

## When to Skip

If the session was purely Q&A, informational, or trivial (no code changes,
no decisions made), do not create any records. Say "Nothing to persist."
The same applies to a turn that only committed, pushed, or merged work that
was already persisted: successful Git bookkeeping is operational evidence,
not a work item, and never warrants a record of its own. Substantive edits,
findings, test results, and open commitments still need persisting, as does
a failed or surprising Git operation worth a diagnosis.

## Safety

Never persist secrets, credentials or unrelated private data. Prefer a status
change to deletion, and delete only when the user explicitly asks. If Reqall is
unavailable, say that persistence did not run.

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
