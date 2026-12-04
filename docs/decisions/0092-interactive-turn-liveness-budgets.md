---
id: ADR-0092
type: adr
status: proposed
owner: architecture
summary: Proposes progress-based liveness budgets for long interactive turns and stall handling through existing interrupt, cutoff and reconciliation rules.
related:
  - ADR-0003
  - ADR-0006
  - ADR-0010
  - ADR-0090
  - ADR-0091
  - runtime.architecture.architecture-program-plan
---

# ADR-0092: Interactive turn liveness budgets

Status: proposed

Date: 2026-12-03. Baseline: `2e4d132a`. Proposed by an agent for owner
review; it changes no accepted decision, code or qualification.

## Context

Real coding turns run for minutes to hours. A test suite or build can produce
no provider output for a long time while the turn is healthy. A provider can
also wedge: the process is alive, nothing progresses, and the turn never ends.

No accepted runtime decision says how a long turn is judged alive or stalled.
The only accepted turn deadline is the trusted 45-second constant of the
first ordinary Codex profile in [ADR-0090](0090-ordinary-user-session-codex-execution-profile.md),
which is a bounded first profile, not a policy for long interactive work.
[ADR-0091](0091-interactive-agent-session-synthetic-vertical-slice.md) binds
deadlines in trusted composition but does not define them. Contained-turn
stays frozen and is out of scope.

Existing rules already constrain any answer:

- Timeout, disconnect or caller abort never produce `known_not_accepted`, a
  terminal outcome or permission to retry ([ADR-0006](0006-orthogonal-runtime-operation-state-and-effect-continuity.md),
  [ADR-0010](0010-contained-agent-turn-v1-operation-authority.md)).
- Interrupt binds the exact active operation and generation; requested
  interrupt, observed terminal, output drain and resource closure are separate
  facts (ADR-0091).
- The native keeper owns accepted autonomous deadlines and their independent
  enforcement; the deadline clock and its acceptance belong to the versioned
  native contract ([program plan](../architecture/agent-runtime-architecture-program-plan.md#native-team-coordination-contract-native-integration),
  item 4). The runtime TS lane owns provider protocol integration, so it alone
  sees provider progress and tool activity.

A comparable product, Multica, uses no wall-clock cap by default and instead
layers an idle budget, a tool budget, a semantic inactivity budget for one
provider, and handshake and first-turn budgets, all measured on a clock that
excludes host sleep. Its code records raising the idle budget from 5 minutes
to 30 minutes to 2 hours after it killed real work
([source audit](https://github.com/agent-teams-ai/engineering-research/blob/b505eae/docs/competitors/multica-targeted-source-audit-2026-12-03.md#agent-execution-runtime)).
The lesson is that a single fixed timeout is either too short for real work
or too long to catch a wedge.

## Decision

### Liveness is judged by progress, not elapsed time

For an interactive turn, the runtime tracks these liveness signals from the
provider integration:

- **progress**: fresh canonical output or a meaningful provider event proven
  to belong to the exact active operation and generation, including tool start
  and tool result. Replayed, stale, heartbeat-only or unattributed session events
  do not reset the turn's budgets; preserve ADR-0091's unknown attribution;
- **active tool**: a tool call attributed to that operation and generation that
  has started and has no result yet;
- **terminal observed**: the provider's terminal result for the operation.

Trusted Host composition binds a liveness profile per provider profile. Callers
cannot override it. The profile has four budgets:

| Budget | Measures | Applies |
| --- | --- | --- |
| First progress | from dispatch claim to the first progress signal | before any progress |
| Silence | time since the last progress signal | while no tool is active |
| Tool | time since the active tool started, without its result | while a tool is active |
| Ceiling | total turn time | always; optional, off unless the profile sets it |

Concurrent tools retain separate identities and start times. Starting a new
tool or completing another must not reset an unfinished tool's budget. A
provider profile without reliable tool attribution declares that limitation
and qualifies its silence budget instead of inventing attribution.

A provider adapter may add one provider-specific semantic budget when the
provider exposes a reliable progress notion beyond output. It uses the same
handling below and is declared in the profile, not hard-coded outside the
adapter.

Default values are not fixed by this decision. They are profile constants
chosen by qualification with real long turns, and the profile records them.

### Qualified repetition handling

Repetitive calls can keep a turn busy without useful progress. Valid tool
events can reset the progress clock, but the silence budget applies only while
no tool is active; the optional ceiling may also be absent.
Call identity alone does not prove lack of progress: identical calls can return
changing results or follow other work. Where that distinction is observable,
the trusted profile may qualify its existing provider-specific semantic
inactivity budget for repetition without fresh relevant results or other
progress. It specifies the canonical call identity, repetition limit and
intentional polling treatment. Comparison stays private; arguments and results
are not added to liveness observations, and no shared call registry is needed.

Once the qualified repetition condition holds, that semantic budget continues
to measure missing progress even while repeated calls start or finish; it
does not depend on the silence budget being active between tools. Exhaustion
uses the existing stall path and records repetition as its reason. It never
extends a different active tool's budget. A profile unable to establish the
required attribution or result semantics declares that limitation and uses its
other qualified budgets. Polling still requires meaningful progress under
the profile; an exemption does not turn stale results or heartbeats into
progress. The runtime never blocks, rewrites or retries a call on this basis.

A comparable gateway, OpenClaw, documents a note on the third identical call
and a stop on the twentieth, with polling tools exempt
([source audit](https://github.com/agent-teams-ai/engineering-research/blob/e99c406/docs/competitors/openclaw-capability-audit-2026-12-03.md#agent-runtime)).

### Clock

Silence, tool and first-progress budgets are measured on a monotonic clock
that excludes host suspension. A laptop that sleeps for 10 minutes has not
been silent for 10 minutes. Suspension intervals are recorded as observations.

The ceiling, when set, is an accepted autonomous deadline enforced by the
native keeper under the native contract. This decision requires that contract
to state its clock domain and whether suspension counts. It does not choose
that representation; reconnect still never extends the deadline.

### Stall handling uses existing rules only

When a budget is exhausted:

1. The runtime records a `stall_detected` observation naming the budget, the
   last progress cursor and any active tool.
2. It issues a targeted interrupt for the exact active operation and
   generation under ADR-0091.
3. If the interrupt does not settle within the trusted profile's interrupt
   settlement bound, distinct from its liveness budgets, the runtime requests
   cutoff (ADR-0003) through the native keeper.
4. The technical turn ends only with the usual terminal, drain and closure
   facts. Missing closure keeps cleanup debt and `reconcile_required`.

A stall never makes the operation claimable again, never becomes
`known_not_accepted`, and never triggers a retry, a fresh session, or a
model or account switch. Retrying or reassigning product work is an
Orchestrator decision made from the recorded observations.

After `terminal observed`, no liveness budget can reclassify the turn as
stalled. Only drain and closure bounds apply.

### Pending replies and resume (2026-12-04)

Use ADR-0091's existing pending-request observation, bound to the exact
operation and generation where attribution is proven. A selected provider
profile may suspend attributable silence and first-progress accounting while
it can prove that execution is waiting on a valid reply. A pending request
alone does not prove that every concurrent tool stopped progressing. Unknown
attribution retains the profile's declared limits; no new waiting-state service
or guessed attribution is required.

Terms used here and in scenarios 10–13: the *native ceiling* is the optional
total-turn-time Ceiling budget above, enforced by the native keeper; an
*unrelated tool deadline* is the Tool budget of a different concurrent tool;
*stale callbacks* and *uncertainty* (uncertain effects or control state) have
their ADR-0091 meanings.

Request expiry bounds reply eligibility. An accepted native ceiling remains
in force under its original clock and may expire during the wait; unrelated
active-tool budgets also continue. A reply alone is not meaningful progress
and does not erase consumed budget. The profile qualifies how its optional
semantic budget treats that wait, preserving its promised total or inactivity
bound without turning every human delay into a stall.

Reattachment to the same active operation preserves its accepted deadline and
known consumed budgets. Restart or restore still follows ADR-0091: old callbacks
are stale, restore creates a new generation, and uncertain handoff/control state
requires reconciliation. It does not authorize replay, recreate a pending grant,
or prove that an old operation resumed. A profile unable to recover its budget
evidence must declare that limitation rather than claim a fresh full allowance
for the same continuing operation.

The pinned LangGraph loop allocates steps per invocation; LangChain's untracked
run counters are distinct from persistent thread counters. Relying only on
per-invocation limits can leave cumulative work unbounded across short resumes.
That conditional source inference motivates qualification of the selected
profile; it does not show that every LangGraph budget resets or prescribe a new
runtime-wide budget store
([L-8 source audit](https://github.com/agent-teams-ai/engineering-research/blob/28f927f6936f8112c2ac36039fa140b84f6045c7/docs/competitors/langgraph-capability-audit-2026-12-04.md#langgraph-l-8)).

### Observability

Liveness state is part of the session observation: last progress cursor and
time, active tool and its start, remaining budget per applicable budget, and
recorded suspension intervals. Observations carry no provider output content
beyond what canonical events already expose.

## Consequences

- Long healthy turns, including long silent tool runs and host sleep, are
  not killed by a fixed timeout.
- A wedged provider is detected by a named budget and ends through the
  existing interrupt and cutoff path, with honest closure facts.
- Provider adapters must emit tool start and tool result as canonical events;
  a provider that cannot will rely on the silence budget only, and the
  profile must say so.
- The native contract gains an explicit clock-domain requirement for the
  ceiling deadline.
- ADR-0090's 45-second constant and contained-turn are unchanged.

### Acceptance scenarios

1. A turn runs a 40-minute test command that prints nothing; the tool budget
   is longer than that: the turn completes, and no stall is recorded.
2. The same turn on a host that sleeps for 10 minutes in the middle: the
   suspension is recorded and does not consume the tool budget.
3. A provider stops emitting events with no active tool: `stall_detected`
   with the silence budget, a targeted interrupt, then terminal and closure
   facts; the operation is not claimable and nothing is retried.
4. The interrupt does not settle: cutoff is requested; missing closure keeps
   `reconcile_required`.
5. The terminal result is observed, then output drain is slow: no stall is
   recorded.
6. A caller tries to submit a longer budget: refused; the profile value
   applies.
7. Replayed, heartbeat-only or unattributed events arrive while a turn is
   stalled: its budget is not reset. With concurrent tools, progress from one
   does not extend the other tool's budget.
8. A qualified profile observes the same failing test call repeatedly with no
   fresh relevant results or other progress: its semantic inactivity budget
   expires even if tools keep starting, and `stall_detected` names repetition;
   nothing is retried.
9. Identical calls return new meaningful results, including qualified polling:
   call identity alone does not declare a stall. Stale results or heartbeats
   still do not reset a budget.
10. A profile proves that a turn waits 20 minutes for a valid permission
    decision, with no earlier native ceiling or unrelated tool deadline:
    attributable silence accounting is suspended and resumes from its prior
    value. The request's expiry still governs whether the reply is accepted.
11. The accepted native ceiling expires during a valid reply wait: that
    deadline is enforced through the existing control/closure path. A reply or
    reattachment cannot extend it.
12. A turn requests approval repeatedly: replies do not erase consumed
    budget. The selected semantic policy and any native ceiling retain their
    qualified bounds; unrelated active tools keep their own deadlines.
13. Restart loses a pending callback or budget evidence: ADR-0091 keeps stale
    requests and uncertain effects explicit. No fresh grant, replay or claimed
    continuing-operation budget is fabricated from a restored conversation.
