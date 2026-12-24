export const cloudDatabaseSchemaVersion = 57;

export const cloudDatabaseModels = [
  "Installation",
  "Repository",
  "RepositorySetupRevision",
  "RepositorySetupProbe",
  "ReleaseRun",
  "Finding",
  "Artifact",
  "ArtifactDeletionJob",
  "Board",
  "BoardBomSnapshot",
  "BoardBomComponent",
  "RepositoryFirmwareSnapshot",
  "RepositoryFirmwareDependency",
  "RepositoryFirmwareAdvisoryWatch",
  "BoardSupplyWatch",
  "BoardSupplyFinding",
  "ComponentLifecycleObservation",
  "RunnerRegistration",
  "RunnerRegistrationEnrollment",
  "RunnerExecutionPolicy",
  "ManagedRunnerIdentity",
  "RunnerJobLease",
  "RunnerRequestNonce",
  "RunnerArtifactUploadCapability",
  "AuditEvent",
  "ReviewPolicyAuditEvent",
  "ReleaseRunResult",
  "ReleaseRunAttempt",
  "ReleaseRunTransitionEvent",
  "WebhookInbox",
  "ControlPlaneJob",
  "ControlPlaneOutbox",
  "ControlPlaneReconciliationItem",
  "ControlPlaneReplayOperation",
  "Review",
  "ReviewRevision",
  "FindingDecision",
  "FindingAssignment",
  "ReviewComment",
  "ReviewApproval",
  "UploadManifest",
  "VisualSnapshot",
  "PcbFootprintSummary",
  "ExternalReviewLink",
  "ApiToken",
  "ExternalReviewInvitation",
  "BillingCustomer",
  "BillingSubscription",
  "BillingEvent",
  "BillingActivity",
  "Workspace",
  "WorkspaceMembership",
  "Project",
  "Revision",
  "Delivery",
  "ProductionBatch",
  "ProductionBatchDefect",
] as const;

export type CloudDatabaseModel = (typeof cloudDatabaseModels)[number];

export * from "./api-token-store.js";
export * from "./billing-store.js";
export * from "./data-export-archive-commitment-store.js";
export * from "./data-export-artifact-snapshot.js";
export * from "./data-export-consistent-snapshot.js";
export * from "./data-export-inventory.js";
export * from "./data-export-manifest.js";
export * from "./data-export-preparation-store.js";
export * from "./data-export-record-snapshot.js";
export * from "./data-lifecycle-store.js";
export * from "./external-review-store.js";
export * from "./finding-decision-store.js";
export * from "./lifecycle-store.js";
export * from "./manufacturing-share-authorization-store.js";
export * from "./pcb-footprint-summary-store.js";
export * from "./platform-admin-store.js";
export * from "./production-outcome-store.js";
export * from "./protected-release-execution-seal-store.js";
export * from "./protected-release-intent-store.js";
export * from "./review-approval-store.js";
export * from "./review-collaboration-store.js";
export * from "./review-comment-store.js";
export * from "./review-policy-store.js";
export * from "./review-store.js";
export * from "./workspace-store.js";
