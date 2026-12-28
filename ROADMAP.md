# Remaining parity work

## 1. Project subscriptions (done)

- Schema-discovered automatic polling at the effective project boundary.
- Independent automatic/manual subscribers; originating write IDs are separate.
- Write-ahead pages with persisted-message receipts before acknowledgement.
- Reload/resume/fork and credential isolation; bounded polling and owned cleanup.
- Legacy compatibility without unsafe account/record-ID suppression.

See README for delivery/lifetime limits. There is no daemon or native SSE stream.

## 2. Sign-in (done)

Pi 1.0 gained an MCP client with its own sign-in, so the dedicated OAuth flow once
planned here is not needed: the extension registers the hosted server with it.

## 3. Enforced persistence

Build on the existing proposal in Reqall #2337, not on a claim that Pi has Codex's
cancellable Stop hook. `agent_end` happens after model output and cannot retract
already-visible text.

Implementation plan:

- Track branch/project-local work revisions and trusted tool results. Distinguish
  successful mutations, executed failed commands, blocked/no-op edits, read-only
  inspection, Git bookkeeping, consulted records and agreed commitments.
- Record evidence inside the shared transport for automatic context calls as
  well as exposed tools; free-form model assertions are not proof.
- Add a structured `reqall_commit_persist_batch` protocol with stable client keys,
  outcome IDs, intended directed links, partial-save state and exact readback.
  Verify current-revision records and complete link pages before marking a batch
  complete. Existing record IDs must survive partial failures and compaction.
- Define uncertain-create recovery explicitly. Do not promise exactly-once writes
  or blindly retry a create unless the server actually supports an idempotency
  contract; search/read back and reconcile uncertain IDs instead.
- Use Pi-supported mutation gating and a bounded follow-up continuation. Keep
  root/subagent ownership clear; another session/project or an old revision must
  not satisfy the current contract. Surface pending/degraded status honestly.
- Provide explicit opt-out/degraded-outage behavior without silently marking
  persistence complete. Final-response visibility limitations must remain
  documented even when mutation and batch gates are enabled.

Acceptance tests: branching/reload/compaction/resume, streaming steering,
late/parallel tool results, no-op/failed shell classification, partial record/link
writes, readback mismatch and pagination, idempotent same-ID recovery, new work
after verification, outage recovery, opt-out and bounded non-looping follow-up.
