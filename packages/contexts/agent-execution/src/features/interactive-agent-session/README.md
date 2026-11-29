---
type: feature
status: accepted
owner: "@agent-teams/agent-execution"
owner_document: ADR-0005
---

# Interactive agent session

ADR-0091 admits this separate technical session owner. It persists scoped input
admission before one provider handoff, correlates output and independent replies,
fences targeted cancellation, and retains uncertainty and cleanup debt. It does
not own teams, tasks, business completion or provider authentication.

The factory in package `./composition` fixes dependencies and scope. Its session
API is separate from trusted Host scheduling controls. `pumpOutput` reads one
bounded step; the Host owns scheduling. No per-turn lock blocks interaction
replies. The PostgreSQL adapter borrows its pool; migration and verification are
explicit. Borrowed clients must provide `on('error', listener)` and matching
`removeListener` forwarding to the underlying checked-out native client; a
query/release-only wrapper is rejected before SQL. The store owns a nonthrowing
listener through query completion and release, discards interrupted clients and
retains unknown COMMIT outcomes. `release` must return only after transferring
custody to the pool's idle handler or destroying the client; a throwing release
retains its error guard because transfer remains unproved. The Host still owns
idle-pool error handling and closing its pool. The additive `interactive_session_v1` namespace never migrates frozen
contained-turn state. Unknown COMMIT/handoff/control is held for reconciliation,
not retried as an external effect. Checkpoint bytes remain with trusted Host
storage; only its selected reference enters this owner record.

Authorization returns a current decision, not a lease across later awaits.
The owner checks it again after durable admission immediately before provider
construction, readiness, input handoff and interaction reply. A refused handoff
retains the same queued input and operation with `known_not_sent`; only another
explicit authorized dispatch can use it. Closing that known-unsent input can
cancel it without manufacturing active provider debt. A refused interaction
stores the original command's `denied` disposition and cancels its callback;
restoring permission cannot replay that answer. Unknown refusal persistence
seals new effects in the current incarnation and retains the original identities
for cleanup and reconciliation. Refusal after native construction still joins
the existing cleanup owner and preserves incomplete custody. A failed durable
cleanup write never prevents the local cutoff, original driver close or custody
attempt. Until closure is confirmed, the same owner retains the handle and
original unfinished opening command; a later cleanup writes that command's
`unknown` disposition without overwriting a confirmed `denied`. An unavailable
store cannot supply a durable refusal or closure receipt. Successful logical
close is retained across a lost cleanup acknowledgement and is not reissued.
The same cleanup owner retains the original pending factory acquisition,
separately from the continuation that can join cleanup. Until that acquisition
settles, even a no-handle custody proof leaves closure unknown and cannot enable
restoring the next generation. A returned handle is captured before its pending
acquisition is released and requires fresh custody proof. Incomplete late
cleanup stays unknown until an explicit cleanup retry, without an automatic
second attempt from opening. A synchronous or asynchronous factory failure
retains the original command's uncertainty and allows explicit custody recovery.
A custody pass begun before factory settlement cannot supply either physical
closure or an inherited logical/grant closure for that acquisition.

The private record reader accepts `denied` alongside predecessor command
dispositions. This is an additive record value, not a SQL schema migration or
qualification of older readers against newly written records. Public reply
types already contain `denied`. Already accepted targeted interruption and
mandatory owner cleanup retain their original control authority after revocation;
this receiver repair does not implement product Run continuation or qualify
native provider self-update.

Provider implementations consume the single erased, type-only
`@agent-teams/agent-execution/interactive-contracts` SPI. Provider configuration
and SDK/native identities remain outside this feature. A successful submit only
means SDK consumption, with provider acceptance unknown. Missing attribution and
usage remain absent. Output limits stop this session and reserve one diagnostic
record; history is not trimmed and the cursor remains monotonic across restore.

Deterministic feature tests are in `tests/features/interactive-agent-session`.
The explicit PostgreSQL test requires an owned `TEST-interactive-pg.*` cluster
and restarts that disposable cluster. This is synthetic durability evidence;
real provider and production Host qualifications remain separate gates.

The [selected command-capacity increment](../../../../../../docs/architecture/capacity-admission-delivery-plan.md#selected-c1-increment-interactive-command-capacity)
reserves one existing command slot for the first interrupt of each nonterminal
input that has not already requested cancellation. New submit/reply admission
checks that obligation inside the same session CAS; exact replay/conflict is
resolved before spending capacity. A repeated interrupt with a fresh command ID
does not issue another control effect. Command receipts and unresolved facts are
retained, including readable records created before this policy. This reserves
durable journal space only; Host ingress, database connections and physical
resource reclamation retain their independent owners and qualification gates.
