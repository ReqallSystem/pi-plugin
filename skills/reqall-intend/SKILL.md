---
name: reqall-intend
description: Record agreed intent (one spec or arch record) and its links in Reqall before starting non-trivial work. Use when the user has agreed an approach and before the first implementation edit.
---

# Record Intent

Write down *what is to be* before doing it. A spec (new behavior) or arch
(structural decision) record created here is the yardstick the `persist`
skill later measures the session's work against: fulfilled intent gets a
`work --implements--> spec` link; unfulfilled intent gets a blocking todo.

This is deliberately small: at most two write calls, usually one.

The Pi extension registers each Reqall operation as a `reqall_<operation>` tool,
so `search` below is `reqall_search`. When Pi's own sign-in is used instead of an
API key, the same tools are named `mcp__reqall__<operation>`. A tool the server
does not support reports that or is missing: use the older-server fallback.

## When to Run

Run only when **both** hold:

1. The work introduces new behavior, a contract, or a structural decision —
   not a chore, a typo, a single-file fix, a question, or chat.
2. The scope is agreed — a plan was accepted, or the user
   confirmed an approach or asked for a specific change.

If either fails, do nothing and say nothing. Over-recording intent creates
spec inflation, which is worse than a missing record.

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

2. **Look for existing intent first** — When the server offers
   `reqall_recall`, call it with a one-sentence description of the intended
   change, `project_name` set, and `kind: "spec"` or `"arch"` as appropriate
   (or omit kind). It returns the best matches with their bodies and links,
   and nothing when nothing is relevant.

   When `reqall_recall` is not offered (older server), call `reqall_search`
   with the same arguments. When the tool schema lists them (older servers do
   not), pass `include_body: true` with a `max_body_chars` budget so the
   bodies come back with the results.

   Call `reqall_get_record` on the best hit if it is still ambiguous: its
   result has `body_truncated: true` or no `body`.

3. **Prefer existing over new**
   - An existing spec/arch already describes this intent → call
     `reqall_get_record` on it unless
     step 2 already returned its whole body, and keep its id: `reqall-persist`
     reconciles the outcome against it. Then
     **update it** via `reqall_remember` (or `reqall_upsert_record` on an
     older server; pass its `id`) only if the agreed scope adds something;
     otherwise leave it as is. On an update send **no** `project_id`: it
     would move the record into that project. `project_name` alone is safe, as
     it only checks the record's current project. Do not update a match from
     another project: link to it.
   - No match → **create one record** with `reqall_remember` (or
     `reqall_upsert_record` on an older server) and the `project_id` from
     step 1.
     When the tool schema lists `project_name`, pass the exact project name
     with it.
     - `kind: "spec"`, `status: "open"` for new or changed behavior.
       Title prefix by area: `SPEC:`, `API:`, `AUTH:`, `DATA:`, `UI:`.
     - `kind: "arch"`, `status: "open"` for a structural decision the work
       will realize. Title prefix `ARCH:`.
     - `body`: what will exist when the work is done, why, the agreed
       approach (the accepted plan summary if there is one), acceptance
       criteria, and explicit non-goals. Write for future semantic search,
       not for this session. Reference the GH issue or ticket if any.
     - `links`: pass the relationships from step 4 **inline on this same
       call** when the tool schema offers `links` — one call creates the
       record and its edges. `reqall_remember` also accepts the inverse
       labels `implemented_by`, `tested_by`, `blocked_by`, `contains` and
       `part_of`, read from the new record's side; `reqall_upsert_record`
       takes only `implements`, `tests`, `blocks`, `parent` and `related`.
       To link two records that already exist, use `reqall_reconcile` with
       `links` (or `reqall_upsert_link` on an older server).

4. **Link** — For each related record found in step 2:
   - new spec is a `parent` of, or `related` to, an existing broader spec
   - new spec `implements` an existing arch decision
   - existing open issue/todo is `related` to the intent it motivated
   - if the task changes tracked behavior, call `reqall_implications` on the
     existing record: `affected` is what implements it, tests it, is blocked
     by it or is contained in it, and `governed_by` is what constrains it.
     On an older server call `reqall_impact` instead (with
     `direction: "semantic"` when the tool schema lists it, since the
     default follows outgoing links only). Link anything downstream that
     this work touches as `related`

5. **Check the link results** — every inline link reports `created`,
   `existing`, or `error`. An `error` is partial persistence: repair it
   with `reqall_reconcile` (or `reqall_upsert_link` on an older server)
   between the two existing records; do not
   save the spec again without its `id`, and never create it twice. Confirm
   with `reqall_list_links` when the result was ambiguous.

6. **Report in one line** — "Intent: #<id> <kind> <title> (created|updated|
   existing), linked to #a, #b." Then start the work.

The extension notes the ids of spec/arch records written here and names them
again when it asks for a save, and after compaction.

## Do Not

- Make a separate call for a link you could have passed inline on the
  `remember` / `upsert_record` call — the second call is the one that
  gets skipped, and an unlinked spec is invisible to
  `implications`.
- Create a record for work that has no agreed scope yet — ask, or wait for
  the plan to be accepted.
- Create more than one spec/arch per task. Sub-scopes belong in the body.
- Create `work`, `todo`, or `issue` records here — those are outcomes,
  which `persist` and `document` handle.
- Duplicate an existing spec because its wording differs. Update or link.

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
