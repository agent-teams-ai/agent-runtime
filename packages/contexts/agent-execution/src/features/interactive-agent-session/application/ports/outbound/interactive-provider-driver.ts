import type {SessionRef} from "../../../domain/session.js";

/** Consumer-owned provider SPI. No SDK, process, environment or native session types. */
export type FailureCode = "invalid-config" | "unavailable" | "dependency-unavailable" |
  "backpressure" | "stale" | "operation-ended" | "unsupported" | "checkpoint-incompatible" |
  "checkpoint-missing" | "provider-failure" | "output-limit" | "unknown";
export type Failure = {readonly ok: false; readonly code: FailureCode; readonly delivery?: "known-not-sent"};
export type Reply<T> = {readonly ok: true; readonly value: T} | Failure;
export type Input = {readonly inputId: string; readonly operationRef: string; readonly content: string};
/** Consumption of stdin/SDK input is not provider acceptance or terminal completion. */
export type Handoff = {readonly inputId: string; readonly operationRef: string; readonly delivery: "client-consumed"; readonly providerAcceptance: "unknown"};
export type SteeringMode = "in-place" | "restart";
export type SteeringToolEffect = "preserved" | "cancelled";
/** Facts a provider profile must declare before the runtime exposes steering. */
export type SteeringProfile = {
  readonly mode: SteeringMode;
  readonly toolCalls: SteeringToolEffect;
  readonly attachments: boolean;
  /** Required for restart-mode profiles; bounds discarded/reissued model requests per turn. */
  readonly maxRestartsPerTurn?: number;
};
export type SteerInput = {readonly inputId: string; readonly operationRef: string; readonly content: string};
export type SteerHandoff = SteerInput & {
  readonly delivery: "provider-accepted";
  readonly modelRequest: SteeringMode;
  readonly toolCalls: SteeringToolEffect;
};
export type InteractionReply = {readonly kind: "permission"; readonly decision: "allow" | "deny"} |
  {readonly kind: "question"; readonly answers: Readonly<Record<string, string>>};
export type EventPayload =
  {readonly kind: "text"; readonly messageRef: string; readonly block: number; readonly text: string; readonly phase: "snapshot" | "complete"} |
  {readonly kind: "tool"; readonly messageRef: string; readonly toolRef: string; readonly name: string; readonly input: unknown} |
  {readonly kind: "tool-result"; readonly toolRef: string; readonly content: unknown; readonly isError: boolean} |
  {readonly kind: "usage"; readonly inputTokens?: number; readonly outputTokens?: number; readonly cumulativeCostUsd?: number} |
  {readonly kind: "result"; readonly outcome: "succeeded" | "failed" | "cancelled" | "unknown"; readonly code?: FailureCode} |
  {readonly kind: "interaction"; readonly interactionRef: string; readonly request: {readonly kind: "permission"; readonly tool: string; readonly input: unknown} | {readonly kind: "question"; readonly questions: unknown}} |
  {readonly kind: "diagnostic"; readonly code: FailureCode | "unknown-event" | "iterator-ended"};
export type Event = {readonly sessionRef: string; readonly operationRef?: string; readonly inputId?: string} & EventPayload;
export type Limits = {readonly queuedInputs: number; readonly inputBytes: number; readonly outputBytes: number; readonly outputEvents: number; readonly pendingInteractions: number; readonly timeoutMs: number};
export type CloseReceipt = {readonly logicallyClosed: true; readonly cleanup: "confirmed" | "unknown"};
export interface Session {
  readonly sessionRef: string;
  readonly submit: (input: Input) => Promise<Reply<Handoff>>;
  /** Optional only when the opened provider profile does not advertise steering. */
  readonly steer?: (input: SteerInput) => Promise<Reply<SteerHandoff>>;
  readonly observe: () => AsyncIterable<Event>;
  readonly respondToInteraction: (ref: string, reply: InteractionReply) => Reply<void> | Promise<Reply<void>>;
  readonly interrupt: (operationRef: string) => Promise<Reply<{readonly requested: true; readonly terminal: "unconfirmed"}>>;
  readonly checkReadiness: () => Promise<Reply<void>>;
  readonly checkpoint: () => Reply<unknown>;
  readonly close: () => Promise<CloseReceipt>;
}
/** Trusted composition resolves provider configuration and private checkpoint bytes. */
export interface OpenConfig extends SessionRef {
  readonly configRevision: string;
  readonly requiredCapabilities: readonly string[];
  readonly checkpointRef?: string;
}
export interface OpenedSession {readonly driver: Session; readonly capabilities: readonly string[]; readonly steering?: SteeringProfile}
export interface DriverFactory {readonly open: (config: OpenConfig) => Promise<OpenedSession>}
