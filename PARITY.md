# Claude/Codex parity review

What this plugin does and does not do is declared per feature in the README's
[Conformance](README.md#conformance) table. This file keeps the history and the
reasons behind the gaps.

## Delivered

| Area | Pi update |
|---|---|
| Originating writes (#5843) | Stable opaque Pi-session digest, invocation-local attribution, per-tool schema discovery, no unsupported session field on older servers. Covers every exposed write, including automatic project upsert, inline links, deletes, SLEEP and merge. |
| Session lifecycle | Host UUID survives reload/resume/compaction/project changes; new/fork sessions get distinct labels. No credentials, paths or raw host IDs in labels. |
| Schema parity | `work`/`info`, inline links (20 maximum), strict-project search, confirmed project merges and `reqall_capabilities`. Additive arguments require positive advertisement. |
| Response handling | Structured and JSON-text project identities and errors; structured partial link results remain visible; bounded output; matching RPC IDs; deadlines and refused redirects. |
| Subscriptions | Automatic schema-gated project subscriptions, five-event polling, persisted-message acknowledgement, strict own-session filtering, reload/rebind/cleanup and isolated manual tools. |
| Intent | New Pi-native command/skill. Reuse one agreed spec/arch, skip chores/questions; preserve the effective binding. |
| Persistence | Guidance for outcome/intent reconciliation, exact record and paginated link readback, same-ID partial-save repair, legacy kind/link fallback, honest failure disclosure. |
| SLEEP | Modern work-log promotion/discard guidance; inspect advertised schemas/candidates; explicit project-merge confirmation. `sleep_candidates` is not described as strictly read-only. |
| Session tracking | Unsaved work, intents and their outcomes tracked from tool results, kept on the session branch and restored after compaction and resume. One bounded save request per run. |
| File context | Records about a file are added to the result of its first read or edit. |
| Sign-in | From Pi 1.0 on the hosted server is registered with Pi's own MCP client, which signs the user in. |
| Workflows | Check and dream skills; intent tools (`recall`, `remember`, `implications`, `reconcile`, `unfinished`) with fallbacks for older servers. |
| Portable project identity | Preserved the pre-existing local implementation and tests in a separate baseline commit; intent skill arguments follow its one-operation routing rule. |

## Remaining gaps (not implemented or claimed)

1. **Subscription extensions.** Automatic turn-boundary polling and scoped manual
   tools are now implemented. Native resource/SSE push, cross-process arbitration
   for two processes opening the exact same Pi session, and offline replay after
   a successfully released cursor remain outside this implementation. Legacy
   servers cannot recover claim-and-advance pages lost on the wire. Manual cursors
   intentionally remain explicitly managed; automatic cleanup never deletes them.
2. **Enforced persistence.** The agent is asked, once, in a follow-up turn, and
   can decline. `agent_end` is not a cancellable Stop hook.
3. **Automatic lookups with Pi's sign-in.** Pi keeps its MCP tokens to itself, so
   context, file notes and updates come from the extension only with
   `REQALL_API_KEY`. Without it the agent is asked to make the calls. Never read
   another harness's credentials.
4. **Saving before compaction.** Unsaved work is carried over it, not saved first.
5. **Decisions made only in conversation** and files changed by shell commands
   are not recognised as such; commands are judged by name.
6. **Delegated agents.** Pi has none of its own. Separate `pi` processes load the
   extension themselves; the parent does not track them.
7. **Broader MCP surface.** Native resource subscriptions, project sharing
   and dynamic registration of every server tool are not in
   this wrapper. Discover schemas deliberately rather than blindly exposing
   every future/destructive tool.

## Verification and boundaries

- `npm test`: TypeScript and routing/lifecycle/attribution/subscription tests on
  source and again on the extracted npm package, plus package assertions. All
  network tests use an asserted fixture-only endpoint.
- Real Pi SessionManager persistence is exercised for resume/reload and forks;
  compaction and new sessions preserve/renew origin as appropriate. Two sessions
  on one account write the same record concurrently with distinct labels.
- Tests cover all exposed writes, context/command upserts, inline links,
  capability pagination/cache isolation, legacy/discovery failures, denied writes,
  structured/JSON-text results, partial link visibility and cancellation.
- Codex PR review regressions reproduce both original defects before the fix:
  cancelling either concurrent discovery waiter no longer cancels the shared
  discovery or strips the other write's attribution; temporary result files are
  instance-isolated and removed on all shutdown reasons and real child-process
  exit. Listeners are registered lazily and removed after cleanup. Reload/resume
  requires fetching a fresh result rather than reusing a removed temporary path.
- Subscription tests cover receipt-before-ack, replay/reload/compaction/tree/fork,
  same-record concurrent sessions, manual/automatic cursor separation, old-server
  fallback, lost responses/enrollments, scope/shape validation, opt-out/throttling,
  credential-boundary isolation, failed cleanup and cancellation. No production
  subscriptions were created during development.
- PR #2's rebind regression reproduces pending-page loss before the fix. Tests
  cover live/restored and modern/legacy pages, repeated replay, cleanup failure,
  and the actual Pi loader with repeated disk reloads before/after receipt. The
  old page is labelled explicitly while the new effective binding stays intact;
  rebind proceeds only after the matching receipt is persisted.
- Installed pi 0.85.1: isolated offline RPC startup loaded all six commands with
  no extension errors and no Reqall/provider request. Existing 0.73-era dev
  dependencies remain; this smoke check is not a full multi-version SDK matrix.
- Read-only production `tools/list` confirmed advertised `session_id` on all
  seven write tools and `work`/`info` kinds. No destructive production smoke test,
  SLEEP run, merge, migration or subscription change was performed.
- The client tests demonstrate propagation, not server transaction/fan-out
  correctness, deployment acceptance, exactly-once delivery or OAuth support.
  Keep cross-plugin #5843 open until the other integrations and server acceptance
  are complete.
