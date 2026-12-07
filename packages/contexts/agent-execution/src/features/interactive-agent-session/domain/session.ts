export interface SessionScope {readonly tenantId: string; readonly projectId: string}
export interface SessionRef extends SessionScope {readonly sessionId: string; readonly generation: number}
export type JsonValue = null | boolean | number | string | readonly JsonValue[] | {readonly [key: string]: JsonValue};
export type SessionStatus = "opening" | "ready" | "unavailable" | "closing" | "closed" | "reconcile_required";
export interface SessionEvent {
  readonly sequence: number;
  readonly generation: number;
  readonly operationId?: string;
  readonly inputId?: string;
  readonly kind: "text" | "tool" | "tool-result" | "usage" | "result" | "interaction" | "diagnostic";
  readonly data: JsonValue;
}
export interface SessionLimits {
  readonly queuedInputs: number;
  readonly inputBytes: number;
  readonly events: number;
  readonly eventBytes: number;
  readonly interactions: number;
  readonly commands: number;
}
export type SessionOutcome = "accepted" | "duplicate" | "conflict" | "stale" | "unavailable" | "backpressure" | "unknown" | "unsupported" | "denied";
export interface SessionReply {readonly status: SessionOutcome; readonly receipt?: {readonly inputId: string; readonly operationId: string}}
export type InputStatus = "admitted" | "dispatching" | "client_consumed" | "succeeded" | "failed" | "cancelled" | "reconcile_required";
export interface SessionInput {
  readonly inputId: string;
  readonly operationId: string;
  readonly content: string;
  readonly status: InputStatus;
  readonly delivery: "admitted" | "dispatching" | "client_consumed" | "known_not_sent" | "unknown";
  readonly cancellationRequested: boolean;
  /** Trusted principal captured at admission; never supplied by the caller or exposed in SessionView. */
  readonly principalId?: string;
}
export interface Interaction {
  readonly interactionId: string;
  readonly generation: number;
  readonly operationId?: string;
  readonly kind: "permission" | "question";
  readonly expiresAt: number;
  readonly state: "pending" | "replying" | "replied" | "cancelled" | "unknown";
}
export interface SessionCommand {
  readonly commandId: string;
  readonly fingerprint: string;
  readonly disposition: "accepted" | "complete" | "unknown";
}
export type SessionSteerState = "dispatching" | "acknowledged" | "queued" | "refused" | "uncertain";
export type SessionSteerReason = "unsupported-capability" | "stale-operation" | "operation-not-active" |
  "principal-mismatch" | "closed-session" | "profile-incompatible" | "restart-limit" | "provider-refused" | "queue-full";
export type SteerOutcome = "acknowledged" | "queued" | "refused" | "uncertain" | "duplicate" | "conflict" | "backpressure" | "denied";
export type SteerRefusalReason = SessionSteerReason;
export type SteerOriginalOutcome = SessionSteerState;
export interface SteerReply {
  readonly status: SteerOutcome;
  readonly reason?: SteerRefusalReason;
  readonly originalOutcome?: SteerOriginalOutcome;
  readonly receipt?: {readonly inputId: string; readonly targetOperationId: string; readonly operationId?: string};
}
export interface SessionSteer {
  readonly commandId: string;
  readonly fingerprint: string;
  readonly inputId: string;
  readonly targetOperationId: string;
  readonly generation: number;
  readonly content: string;
  readonly principalId: string;
  readonly allowRestart: boolean;
  readonly allowToolCancellation: boolean;
  readonly status: SessionSteerState;
  readonly queuedOperationId?: string;
  readonly modelRequest?: "in-place" | "restart";
  readonly toolCalls?: "preserved" | "cancelled";
  readonly reason?: SessionSteerReason;
}
export interface SessionSteerView {
  readonly commandId: string;
  readonly inputId: string;
  readonly targetOperationId: string;
  readonly generation: number;
  readonly status: SessionSteerState;
  readonly queuedOperationId?: string;
  readonly modelRequest?: "in-place" | "restart";
  readonly toolCalls?: "preserved" | "cancelled";
  readonly reason?: SessionSteerReason;
}
export interface SessionView extends SessionRef {
  readonly revision: number;
  readonly status: SessionStatus;
  readonly inputs: readonly {readonly inputId: string; readonly operationId: string; readonly status: InputStatus; readonly delivery: SessionInput["delivery"]; readonly cancellationRequested: boolean}[];
  readonly steers: readonly SessionSteerView[];
  readonly events: readonly SessionEvent[];
}
/** Private owner record. Prompts, commands, principal IDs and checkpoint references are never caller snapshots. */
export interface SessionRecord extends SessionRef {
  readonly schemaVersion: 1;
  readonly revision: number;
  readonly configRevision: string;
  readonly requiredCapabilities: readonly string[];
  readonly status: SessionStatus;
  readonly controlPending: boolean;
  readonly limits: SessionLimits;
  readonly inputs: readonly SessionInput[];
  readonly interactions: readonly Interaction[];
  readonly commands: readonly SessionCommand[];
  /** Optional only for records written before ADR-0093 adoption. */
  readonly steers?: readonly SessionSteer[];
  readonly events: readonly SessionEvent[];
  readonly checkpointRef?: string;
}
export function sessionView(record: SessionRecord): SessionView {
  return structuredClone({sessionId: record.sessionId, generation: record.generation, tenantId: record.tenantId,
    projectId: record.projectId, revision: record.revision, status: record.status,
    inputs: record.inputs.map(({inputId, operationId, status, delivery, cancellationRequested}) => ({inputId, operationId, status, delivery, cancellationRequested})),
    steers: (record.steers ?? []).map(({commandId, inputId, targetOperationId, generation, status, queuedOperationId, modelRequest, toolCalls, reason}) =>
      ({commandId, inputId, targetOperationId, generation, status, ...(queuedOperationId === undefined ? {} : {queuedOperationId}),
        ...(modelRequest === undefined ? {} : {modelRequest}), ...(toolCalls === undefined ? {} : {toolCalls}), ...(reason === undefined ? {} : {reason})})),
    events: record.events});
}
export function sameScope(left: SessionScope, right: SessionScope): boolean {
  return left.tenantId === right.tenantId && left.projectId === right.projectId;
}
export function terminal(status: InputStatus): boolean {return ["succeeded", "failed", "cancelled"].includes(status);}
export function utf8Bytes(value: string): number {
  let length = 0;
  for (const character of value) {const point = character.codePointAt(0)!; length += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;}
  return length;
}
const id = (value: string): boolean => typeof value === "string" && /^[A-Za-z0-9:._-]{1,128}$/u.test(value);
const steerStates: readonly SessionSteerState[] = ["dispatching", "acknowledged", "queued", "refused", "uncertain"];
const steerReasons: readonly SessionSteerReason[] = ["unsupported-capability", "stale-operation", "operation-not-active",
  "principal-mismatch", "closed-session", "profile-incompatible", "restart-limit", "provider-refused", "queue-full"];
function invalidContents(record: SessionRecord): boolean {
  const steers = record.steers ?? [];
  return record.inputs.some(input => !id(input.inputId) || !id(input.operationId) || typeof input.content !== "string" || utf8Bytes(input.content) > record.limits.inputBytes ||
        !["admitted", "dispatching", "client_consumed", "succeeded", "failed", "cancelled", "reconcile_required"].includes(input.status) ||
        !["admitted", "dispatching", "client_consumed", "known_not_sent", "unknown"].includes(input.delivery) ||
        typeof input.cancellationRequested !== "boolean" || input.principalId !== undefined && !id(input.principalId)) ||
      record.commands.some(command => !id(command.commandId) || typeof command.fingerprint !== "string" || !["accepted", "complete", "unknown"].includes(command.disposition)) ||
      record.interactions.some(interaction => !id(interaction.interactionId) || !Number.isSafeInteger(interaction.generation) || interaction.generation < 1 || interaction.generation > record.generation || !Number.isFinite(interaction.expiresAt) ||
        !["permission", "question"].includes(interaction.kind) || !["pending", "replying", "replied", "cancelled", "unknown"].includes(interaction.state) ||
        interaction.operationId !== undefined && !record.inputs.some(input => input.operationId === interaction.operationId)) ||
      record.events.some((event, index) => event.sequence !== index + 1 || !Number.isSafeInteger(event.generation) || event.generation < 1 || event.generation > record.generation) ||
      steers.some(steer => !id(steer.commandId) || !id(steer.inputId) || !id(steer.targetOperationId) || !id(steer.principalId) ||
        !Number.isSafeInteger(steer.generation) || steer.generation < 1 || steer.generation > record.generation ||
        typeof steer.content !== "string" || utf8Bytes(steer.content) > record.limits.inputBytes ||
        typeof steer.allowRestart !== "boolean" || typeof steer.allowToolCancellation !== "boolean" || !steerStates.includes(steer.status) ||
        !record.inputs.some(input => input.operationId === steer.targetOperationId) ||
        !record.commands.some(command => command.commandId === steer.commandId && command.fingerprint === steer.fingerprint) ||
        steer.queuedOperationId !== undefined && (!id(steer.queuedOperationId) || !record.inputs.some(input =>
          input.operationId === steer.queuedOperationId && input.inputId === steer.inputId && input.content === steer.content && input.principalId === steer.principalId)) ||
        steer.modelRequest !== undefined && !["in-place", "restart"].includes(steer.modelRequest) ||
        steer.toolCalls !== undefined && !["preserved", "cancelled"].includes(steer.toolCalls) ||
        steer.reason !== undefined && !steerReasons.includes(steer.reason) ||
        steer.status === "acknowledged" && (steer.modelRequest === undefined || steer.toolCalls === undefined) ||
        steer.status === "queued" && steer.queuedOperationId === undefined ||
        steer.status === "refused" && steer.reason === undefined) ;
}
function invalidIdentity(record: Omit<SessionRecord, "schemaVersion"> & {readonly schemaVersion: unknown}): boolean {
  const validStatus = ["opening", "ready", "unavailable", "closing", "closed", "reconcile_required"].includes(record.status);
  return (record.schemaVersion !== 1 || ![record.tenantId, record.projectId, record.sessionId].every(id) ||
      !Number.isSafeInteger(record.generation) || record.generation < 1 || !Number.isSafeInteger(record.revision) || record.revision < 0 ||
      !validStatus || typeof record.controlPending !== "boolean" || typeof record.configRevision !== "string" || !record.configRevision );
}
export function validateRecord(record: SessionRecord): void {
  const steers = record.steers ?? [];
  if (invalidIdentity(record) ||
      !["queuedInputs", "inputBytes", "events", "eventBytes", "interactions", "commands"].every(name => Number.isSafeInteger(record.limits[name as keyof SessionLimits]) && record.limits[name as keyof SessionLimits] > 0) ||
      record.commands.length > record.limits.commands || steers.length > record.limits.commands ||
      record.events.length > record.limits.events + 1 ||
      record.events.length > record.limits.events && (record.events.at(-1)?.kind !== "diagnostic" || JSON.stringify(record.events.at(-1)?.data) !== '{"code":"output-limit"}') ||
      new Set(record.inputs.map(input => input.inputId)).size !== record.inputs.length ||
      new Set(record.inputs.map(input => input.operationId)).size !== record.inputs.length ||
      new Set(record.commands.map(command => command.commandId)).size !== record.commands.length ||
      new Set(record.interactions.map(interaction => JSON.stringify([interaction.generation, interaction.interactionId]))).size !== record.interactions.length ||
      new Set(steers.map(steer => steer.commandId)).size !== steers.length ||
      new Set(steers.map(steer => steer.inputId)).size !== steers.length ||
      invalidContents(record)) {
    throw new TypeError("interactive_session_record_invalid");
  }
}
