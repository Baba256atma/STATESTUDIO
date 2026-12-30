"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  createInitialNexoraExecutiveShellApplicationState,
  getNexoraExecutiveShellIdentity,
  nexoraExecutiveShellIdentity,
  nexoraExecutiveShellVersion,
} from "@/app/lib/nex-mvp/nexoraExecutiveShell";
import {
  NEXORA_MVP_DEFAULT_PRESENTATION_STATE,
  getNexoraMVPWorkspaceRegistry,
  type NexoraMVPPresentationState,
  type NexoraMVPWorkspaceKind,
} from "@/app/lib/nex-mvp/nexoraMVPApplicationFoundation";
import {
  applyNexoraMVPFlowDomainAction,
  beginNexoraMVPFlowPendingAction,
  classifyNexoraMVPFlowDomainAction,
  containNexoraMVPFlowDomainForManagerWorkspace,
  createEmptyNexoraMVPFlowDomainState,
  createInitialNexoraMVPFlowDomainState,
  deriveNexoraMVPExecutiveFlowContext,
  isNexoraMVPProductFixtureDecisionId,
  deriveNexoraMVPExecutiveWorkflowPresentation,
  failNexoraMVPFlowPendingAction,
  overlayNexoraMVPPresentationStatus,
  projectNexoraMVPCatalogDecisionStatusesFromFlowDomain,
  projectNexoraMVPFlowDecisionsFromCanonicalRuntime,
  projectNexoraMVPFlowExecutionsFromCanonicalRuntime,
  resolveNexoraMVPFlowPresentationActions,
} from "@/app/lib/nex-mvp/nexoraMVPExecutiveFlow";
import {
  advisorMessagesForScope,
  replaceAdvisorMessagesForScope,
  type NexoraMVPIntelligenceAction,
  type ScopedAdvisorRecord,
} from "@/app/lib/nex-mvp/nexoraMVPExecutiveIntelligence";
import { projectNexoraExecutiveDataStatus, projectNexoraExecutiveStorageStatus } from "@/app/lib/nex-mvp/nexoraMVPExecutiveDataStatus";
import { nexoraManagerMvpReleaseBaselineIdentity } from "@/app/lib/nex-mvp/nexoraManagerMvpReleaseBaseline";
import { classifyDeckStageParticipant, type StageInventoryMember } from "@/app/lib/nex-mvp/nexoraMvpComposedPopulation";
import type { NexoraMVPDataRealityDatasetScenario } from "@/app/lib/nex-mvp/nexoraMVPDataRealityStageBridge";
import {
  getCsvRealDataImport,
  getCsvRealDataImportVersion,
  listCsvImportCandidates,
  listCsvRealDataImports,
  releaseWorkspaceCsvAuthority,
  subscribeCsvRealDataImports,
  type CsvCommittedImport,
} from "@/app/lib/data-reality/csvRealDataImportStore";
import {
  catalogWithVisibleManagementSubjects,
  getWorkspaceManagementSubjectRevision,
  subscribeWorkspaceManagementSubjects,
} from "@/app/lib/managed-subject-identity/workspaceManagementSubject";
import {
  bindCsvRealDataImportDurabilityPersistence,
  getCsvDurabilityHealth,
  persistCsvRealDataImportDurabilityBrowser,
  recoverCsvRealDataImportDurabilityBrowser,
  subscribeCsvDurabilityHealth,
} from "@/app/lib/data-reality/csvRealDataImportDurability";
import { ensureCsvMvpDemoBootstrap } from "@/app/lib/data-reality/csvRealDataMvpDemoBootstrap";
import { deckIdentityForDemoProfile, NEXORA_EXECUTIVE_DECK_ID } from "@/app/lib/deck/nexoraDeckIdentityContract";
import { ensureManagerExecutiveDeck, managerDeckWorkspaceEligible } from "@/app/lib/deck/nexoraDeckRegistryAuthority";
import { listManagerDeckDatasetIds } from "@/app/lib/deck/nexoraDeckDatasetReferenceAuthority";
import { answerExistingAnalyticalFollowUp, answerUnsupportedAnalyticalRequest, recognizesNexoFamilyAdvisorInquiry } from "@/app/lib/nexo-family/nexoFamilyAdvisorRoute";
import { resolveDeckStageCatalogMode, resolveDeckStageProjection, retainDeckStageSelection } from "@/app/lib/deck/nexoraDeckStageProjection";
import { getDeckDatasetReferenceSnapshot, recoverDeckDatasetReferencesFromStorage, subscribeDeckDatasetReferences } from "@/app/lib/deck/nexoraDeckDatasetReferenceRegistry";
import { getDeckRegistrySnapshot, recoverDeckRegistryFromStorage, subscribeDeckRegistry } from "@/app/lib/deck/nexoraDeckRegistry";
import { demoProfileImportPrefix, isDemoProfileId, MANUFACTURING_DEMO_PROFILE_ID, PROJECT_DEMO_PROFILE_ID } from "@/app/lib/demo-profile/demoProfileContract";
import { demoProfileMutationAllowed } from "@/app/lib/demo-profile/demoProfileOwnership";
import { resolveActiveDemoProfileStageMaterials } from "@/app/lib/demo-profile/demoProfileStageCatalog";
import { publishBusinessDemoActivation } from "@/app/lib/demo-profile/businessDemoActivation";
import { ensureBusinessDemoPackage } from "@/app/lib/demo-profile/businessDemoPackage";
import { resolveBusinessDemoStageMaterials } from "@/app/lib/demo-profile/businessDemoStageCatalog";
import { ensureManufacturingDemoPackage } from "@/app/lib/demo-profile/manufacturingDemoPackage";
import { ensureProjectDemoPackage } from "@/app/lib/demo-profile/projectDemoPackage";
import { resetActiveDemo, subscribeDemoReset } from "@/app/lib/demo-profile/demoProfileReset";
import { retireAllDemoProfileImports } from "@/app/lib/demo-profile/demoProfilePackageTransition";
import {
  readStoredDemoProfile,
  subscribeDemoProfile,
} from "@/app/lib/demo-profile/demoProfileStore";
import {
  acceptNewManagerPersistenceWorkspaceId,
  readLiveExecutiveDataWorkspaceId,
  resolveLiveExecutiveDataWorkspace,
  resolveStageActiveManagerWorkspaceId,
} from "@/app/lib/workspace/managerWorkspaceIdentity";
import { isRealManagerWorkspaceId, productFixturesPermittedForWorkspace } from "@/app/lib/workspace/liveManagerDataWorkspaceGuard";
import { BUSINESS_DEMO_WORKSPACE_ID, DEMO_WORKSPACE_ID } from "@/app/lib/workspace/workspaceRegistryContract";
import { hostedManagerRegistryRecovery, type NexoraDeploymentMode } from "@/app/lib/auth/nexoraDeploymentMode";
import { loadHostedManagerSnapshot } from "@/app/lib/workspace-auth/hostedManagerDataClient";
import { loadHostedOperations, saveHostedOperations } from "@/app/lib/workspace-auth/hostedOperationalClient";
import { setHostedManagerDataPhase } from "@/app/lib/workspace-auth/hostedManagerDataPhase";
import { isCustomerHostedWorkspaceId } from "@/app/lib/workspace-auth/hostedWorkspaceId";
import {
  bindNexoraAccountStorage,
  legacyBusinessRecordsPresent,
  hostedAccountSessionKey,
  hostedAccountStorageUserId,
  nexoraAccountStorageGeneration,
} from "@/app/lib/workspace-auth/hostedAccountStorage";
import { hostedResponseStillCurrent } from "@/app/lib/workspace-auth/hostedStaleResponse";
import {
  HOSTED_ACCOUNT_EPOCH_KEY,
  publishHostedAccountEpoch,
  readHostedSessionWatch,
  type HostedSessionWatch,
} from "@/app/lib/workspace-auth/hostedSessionWatch";
import type { NexoraAuthProviderId } from "@/app/lib/auth/nexoraAuthProviders";
import { ANONYMOUS_NEXORA_SESSION, type NexoraClientSessionProjection } from "@/app/lib/auth/nexoraPrincipal";
import { recoverWorkspaceRegistryFromStorage, subscribeWorkspaceRegistry } from "@/app/lib/workspace/workspaceRegistryStore";
import { syncWorkspaceDeletionGuards } from "@/app/lib/workspace/workspaceDeletionLifecycle";
import { coordinateWorkspaceMutation, coordinateCanonicalStoreMutation, installWorkspaceAuthorityStorageSync } from "@/app/lib/workspace/workspaceAuthorityFence";
import { workspaceMutationsBlocked } from "@/app/lib/workspace/workspaceDeletionGuard";
import type {
  CsvSemanticClarification,
  CsvSemanticClarificationResult,
} from "@/app/lib/data-reality/csvSemanticUnderstanding";
import { answerCsvSemanticInquiry } from "@/app/lib/data-reality/csvSemanticUnderstanding";
import {
  answerAdvisorDataInquiry,
  applyAdvisorDataSemanticClarification,
  classifyAdvisorDataConversation,
  emptyAdvisorDataDialogue,
  type AdvisorDataInquiryDiagnostics,
} from "@/app/lib/manager-object/nexoraAdvisorDataInquiry";
import type { ExecutiveSourceAdvisorContext } from "@/app/lib/data-reality/executiveSourceIntelligence";
import type { NexoraLiveCommittedObservation } from "@/app/lib/data-reality/liveDataConnectorFoundation";
import type { NexoraProactiveAdvisorBrief } from "@/app/lib/data-reality/proactiveAdvisorDelivery";
import {
  alignPresentationViewModelToStageKpiTruth,
  getDataRealityAwareStageObjectBindingFromExperience,
  resolveNexoraMVPDataRealityAwareStageExperience,
} from "@/app/lib/nex-mvp/nexoraMVPDataRealityAwareStageExperience";
import { resolveNexoraMVPDataRealityAwareAdvisorExperience } from "@/app/lib/nex-mvp/nexoraMVPDataRealityAwareAdvisorExperience";
import { resolveNexoraMVPDataRealityAwareFocusAttentionExperience } from "@/app/lib/nex-mvp/nexoraMVPDataRealityAwareFocusAttentionExperience";
import {
  applyDataRealityAwareSceneChoreographyToStagePresentation,
  resolveNexoraMVPDataRealityAwareSceneChoreography,
} from "@/app/lib/nex-mvp/nexoraMVPDataRealityAwareSceneChoreography";
import {
  applyDataRealityAwareConnectionsContextToStagePresentation,
  resolveNexoraMVPDataRealityAwareConnectionsContext,
} from "@/app/lib/nex-mvp/nexoraMVPDataRealityAwareConnectionsContext";
import { applyDataRealityObjectVisualStateToStagePresentationWithRetention } from "@/app/lib/nex-mvp/nexoraMVPDataRealityObjectVisualState";
import { applyDataRealityFocusSceneChoreographyToStagePresentation } from "@/app/lib/nex-mvp/nexoraMVPDataRealityFocusSceneChoreography";
import { applyDataRealityConnectionsContextVisualStateToStagePresentation } from "@/app/lib/nex-mvp/nexoraMVPDataRealityConnectionsContextVisualState";
import { applyDataRealityExecutiveReadabilityToStagePresentation } from "@/app/lib/nex-mvp/nexoraMVPDataRealityExecutiveReadability";
import { applyExecutiveFocusVisualGrammarToStagePresentation } from "@/app/lib/nex-mvp/nexoraMVPExecutiveFocusVisualGrammar";
import { applyExecutiveNetworkTopologyToStagePresentation } from "@/app/lib/nex-mvp/nexoraMVPExecutiveNetworkTopology";
import { applyExecutivePresentationPlaneToStagePresentation } from "@/app/lib/nex-mvp/nexoraMVPExecutivePresentationPlane";
import { applyExecutiveStageFixedCameraToStagePresentation } from "@/app/lib/nex-mvp/nexoraMVPExecutiveStage2DFixedCamera";
import { applyExecutiveStage2DTopologyPlaneToStagePresentation } from "@/app/lib/nex-mvp/nexoraMVPExecutiveStage2DTopologyPlane";
import { applyExecutiveStage2DTopologyRecompositionToStagePresentation } from "@/app/lib/nex-mvp/nexoraMVPExecutiveStage2DTopologyRecomposition";
import { applyExecutiveStageObjectLabelTerritoryToStagePresentation } from "@/app/lib/nex-mvp/nexoraMVPExecutiveStageObjectLabelTerritory";
import { applyNexoraMVPExecutiveCollectionIntegrity } from "@/app/lib/nex-mvp/nexoraMVPExecutiveCollectionIntegrity";
import {
  buildNexoraMVPAdvisorContextBridge,
  buildNexoraMVPTimelineContextBridge,
  buildNexoraMVPExecutiveChangeSnapshot,
  createEmptyNexoraMVPObjectInteractionCatalog,
  createInitialNexoraMVPObjectInteractionState,
  deriveNexoraMVPStageInteractionPresentation,
  jumpNexoraMVPObjectInteractionNavigationTrail,
  mapNexoraMVPInteractionStateToApplicationSubjects,
  openNexoraMVPExecutiveChangeCollection,
  openNexoraMVPExecutiveQueueCollection,
  alignExecutiveInteractionToCatalog,
  resetNexoraMVPObjectInteractionOverview,
  resolveNexoraMVPInteractionSubject,
  acknowledgeNexoraMVPExecutiveChanges,
  beginNexoraMVPDailyPreparation,
  beginNexoraMVPMeetingPreparation,
  focusSuppliedInteractionSubject,
  selectNexoraMVPInteractionSubject,
  stepBackNexoraMVPObjectInteraction,
  stepForwardNexoraMVPObjectInteraction,
  executeNexoraMVPNextBestAction,
  type NexoraMVPObjectInteractionState,
} from "@/app/lib/nex-mvp/nexoraMVPObjectInteraction";
import {
  ensureExecutiveChangeBaseline,
  EXECUTIVE_CHANGE_PRODUCTIVITY_CATEGORY,
} from "@/app/lib/spatial-presentation/executiveStageChangeIntelligence";
import {
  applyNexoraMVPConversationalCommand,
} from "@/app/lib/nex-mvp/nexoraMVPConversationalRuntimeBridge";
import type { NexoraConversationalCommand } from "@/app/lib/conversational-control/conversationalCommand";
import type { NexoraConversationalWorkspaceActionPayload } from "@/app/lib/conversational-control/conversationalIntent";
import { executeNexoraConversationalExperience } from "@/app/lib/conversational-control/conversationalExperienceOrchestrator";
import { completeNexoraLlmManagerPresentation } from "@/app/lib/conversational-control/nexoraLlmManagerPresentation";
import { readHostedLlmWorkspaceId } from "@/app/lib/workspace-auth/hostedActiveWorkspace";
import type { HostedWorkspaceProjection } from "@/app/lib/workspace-auth/hostedWorkspaceRecord";
import {
  ECA_EXECUTIVE_ACTION_PLAN_IDENTITY,
  planEcaExecutiveConversationAction,
  type EcaConversationActionPlan,
} from "@/app/lib/nexora-conversation/ecaExecutiveIntentActionPlan";
import {
  ECA_EXECUTIVE_INITIATIVE_IDENTITY,
  judgeEcaExecutiveInitiative,
  type EcaExecutiveInitiativeJudgment,
} from "@/app/lib/nexora-conversation/ecaExecutiveInitiativeJudgment";
import {
  ECA_EXECUTIVE_INFORMATION_NEED_IDENTITY,
  judgeEcaExecutiveInformationNeed,
  type EcaExecutiveInformationNeedJudgment,
} from "@/app/lib/nexora-conversation/ecaExecutiveInformationNeed";
import {
  ECA_EXECUTIVE_ANSWER_INTAKE_IDENTITY,
  judgeEcaExecutiveAnswerIntake,
  type EcaExecutiveAnswerIntakeJudgment,
} from "@/app/lib/nexora-conversation/ecaExecutiveAnswerIntake";
import {
  ECA_EXECUTIVE_DIALOGUE_STRATEGY_IDENTITY,
  judgeEcaExecutiveDialogueStrategy,
  type EcaExecutiveDialogueStrategy,
} from "@/app/lib/nexora-conversation/ecaExecutiveDialogueStrategy";
import {
  ECA_EXECUTIVE_RECOMMENDATION_IDENTITY,
  judgeEcaExecutiveRecommendation,
  type EcaExecutiveRecommendationJudgment,
} from "@/app/lib/nexora-conversation/ecaExecutiveRecommendation";
import {
  ECA_EXECUTIVE_COMMITMENT_IDENTITY,
  judgeEcaExecutiveCommitment,
  type EcaExecutiveCommitmentJudgment,
} from "@/app/lib/nexora-conversation/ecaExecutiveCommitment";
import {
  ECA_EXECUTIVE_EXECUTION_READINESS_IDENTITY,
  judgeEcaExecutiveExecutionReadiness,
  type EcaExecutiveExecutionReadinessJudgment,
} from "@/app/lib/nexora-conversation/ecaExecutiveExecutionReadiness";
import {
  ECA_LIVE_EXECUTION_IDENTITY,
  judgeEcaLiveExecution,
  type EcaLiveExecutionJudgment,
} from "@/app/lib/nexora-conversation/ecaLiveExecution";
import {
  ECA_OUTCOME_DIALOGUE_IDENTITY,
  judgeEcaExecutiveOutcome,
  type EcaExecutiveOutcomeJudgment,
} from "@/app/lib/nexora-conversation/ecaExecutiveOutcome";
import {
  ECA_LEARNING_CLOSURE_IDENTITY,
  judgeEcaExecutiveLearningClosure,
  type EcaExecutiveLearningClosureJudgment,
} from "@/app/lib/nexora-conversation/ecaExecutiveLearningClosure";
import type { EcaWorkingConversationContext } from "@/app/lib/nexora-conversation/ecaWorkingConversationContext";
import {
  NEXORA_FINAL3_NATURAL_REFERENCE_IDENTITY,
} from "@/app/lib/conversational-control/conversationalSubjectRegistry";
import { NEXORA_FINAL3_EXECUTIVE_EXPLAIN_IDENTITY } from "@/app/lib/manager-object/managerObjectExplainEngine";
import { nexoraMvpFinal61NluIdentity } from "@/app/lib/manager-object/nexoraMvpFinal61NaturalLanguageUnderstanding";
import { nexoraMvpFinal62ContinuityIdentity } from "@/app/lib/manager-object/nexoraMvpFinal62ConversationContinuity";
import { nexoraMvpFinal63ClarificationIdentity } from "@/app/lib/manager-object/nexoraMvpFinal63SmartClarification";
import { nexoraMvpFinal64CommunicationIdentity } from "@/app/lib/manager-object/nexoraMvpFinal64TrustedCommunication";
import { nexoraMvpFinal65GuidanceIdentity } from "@/app/lib/manager-object/nexoraMvpFinal65Guidance";
import { nexoraMvpFinal66TypeCIdentity } from "@/app/lib/manager-object/nexoraMvpFinal66TypeCCertification";
import { nexoraNca1Identity } from "@/app/lib/manager-object/nexoraNca1ConversationArchitecture";
import { nexoraNca2Identity } from "@/app/lib/manager-object/nexoraNca2ConversationState";
import { nexoraNca3Identity } from "@/app/lib/manager-object/nexoraNca3QuestionIntelligence";
import { nexoraNca4Identity } from "@/app/lib/manager-object/nexoraNca4AdvisoryIntelligence";
import { nexoraNca5Identity } from "@/app/lib/manager-object/nexoraNca5InitiativeIntelligence";
import { nexoraNca6Identity } from "@/app/lib/manager-object/nexoraNca6CommunicationIntelligence";
import { nexoraNca7Identity } from "@/app/lib/manager-object/nexoraNca7EndToEndOrchestration";
import {
  csvSemanticClarificationTopicId,
  beginNcaCsvSemanticClarification,
  endNcaCsvSemanticClarification,
  NCA_CSV_SEMANTIC_PURPOSE,
  resolveNcaCsvSemanticReply,
} from "@/app/lib/manager-object/nexoraNcaCsvSemanticClarification";
import {
  applyEntranceCenterSubject,
  createNexoraEntranceSession,
  isNexoraEntranceRestrained,
  projectNexoraEntranceCatalog,
  stabilizeEntranceCatalog,
  writeStoredEntranceIdentity,
  readStoredEntranceIdentity,
} from "@/app/lib/nexora-entrance/nexoraEntranceExperience";
import type { NexoraEntranceSession } from "@/app/lib/nexora-entrance/nexoraEntranceTypes";
import {
  beginNexoraGuidedEntranceIntroduction,
  composeNexoraGuidedEntranceIntroMessage,
  guidedEntranceOf,
  stageEducationOf,
  acknowledgeNexoraStageEducationInteraction,
  withActiveNexoraGuidedEntrance,
} from "@/app/lib/nexora-entrance/nexoraGuidedEntranceExperience";
import { conversationContinuityOf } from "@/app/lib/nexora-entrance/nexoraEntranceConversationContinuity";
import {
  acknowledgeNexoraObjectEducationInteraction,
  objectEducationOf,
} from "@/app/lib/nexora-entrance/nexoraObjectEducationExperience";
import { conversationEducationOf } from "@/app/lib/nexora-entrance/nexoraConversationEducationExperience";
import {
  resetNexoraExperienceAwareStageOverview,
  resolveExecutiveExperienceContext,
  resolveExperienceAwareAdvisorSubject,
} from "@/app/lib/nexora-entrance/nexoraExecutiveExperienceContext";
import { attentionEducationOf } from "@/app/lib/nexora-entrance/nexoraAttentionEducationExperience";
import { dataEducationOf } from "@/app/lib/nexora-entrance/nexoraDataEducationExperience";
import { visualEducationOf } from "@/app/lib/nexora-entrance/nexoraVisualEducationExperience";
import { decisionLoopEducationOf } from "@/app/lib/nexora-entrance/nexoraDecisionLoopEducationExperience";
import { trustReviewOf } from "@/app/lib/nexora-entrance/nexoraTrustReviewExperience";
import { personalDemoHandoffOf } from "@/app/lib/nexora-entrance/nexoraPersonalDemoHandoffExperience";
import {
  applyNexoraGuidedAttentionRuntime,
  emptyNexoraGuidedAttentionRuntime,
  type NexoraGuidedAttentionTarget,
} from "@/app/lib/director/nexoraGuidedAttentionPresentation";
import {
  emptyNexoraVisualViewRuntime,
  type NexoraVisualViewRuntime,
} from "@/app/lib/director/nexoraVisualIntelligence";
import { commitNexoCausePresentation } from "@/app/lib/director/nexoraSemanticPresentationDirector";
import type {
  NexoraConversationalAdvisorGrounding,
  NexoraConversationalExperienceTrace,
  NexoraConversationalMessage,
} from "@/app/lib/conversational-control/conversationalExperience";
import { createEmptyNexoraExecutiveContextSnapshot, freezeExecutiveContextSnapshot } from "@/app/lib/conversational-control/executiveContextSnapshot";
import type { NexoraExecutiveContextSnapshot } from "@/app/lib/conversational-control/executiveContextSnapshot";
import { toNexoraConversationContextSnapshot } from "@/app/lib/conversational-control/executiveContextProjection";
import { syncNexoraExecutiveContextFromRuntimeState } from "@/app/lib/nex-mvp/nexoraMVPExecutiveContextAwareness";
import { projectManagerObjectConversationalSubjects } from "@/app/lib/manager-object/managerObjectCatalog";
import {
  followUpSubjectReference,
  stageParticipantFocusId,
  usesVisibleOrganizationalSubject,
  type NexoraRuntimeSubjectReference,
} from "@/app/lib/manager-object/nexoraSubjectReference";
import {
  activateManagerObjectFromClick,
  createEmptyManagerObjectSession,
  type ManagerObjectSession,
} from "@/app/lib/manager-object/managerObjectActive";
import { createEmptyNexoraExecutiveScenarioSession } from "@/app/lib/conversational-control/executiveScenarioResolver";
import type { NexoraExecutiveScenarioSession } from "@/app/lib/conversational-control/executiveScenarioResolver";
import { createEmptyNexoraExecutiveDecisionSession } from "@/app/lib/conversational-control/executiveDecisionAuthority";
import type { NexoraExecutiveDecisionSession } from "@/app/lib/conversational-control/executiveDecisionAuthority";
import {
  createNexoraCanonicalDecisionRuntime,
  hydrateNexoraCanonicalDecisionRuntimeRecords,
  NEXORA_CANONICAL_DECISION_RUNTIME_SESSION_KEY,
  serializeNexoraCanonicalDecisionRuntimeState,
} from "@/app/lib/conversational-control/executiveDecisionRuntimeAdapter";
import type { NexoraCanonicalDecisionRuntime } from "@/app/lib/conversational-control/executiveDecisionRuntimeAdapter";
import {
  createNexoraCanonicalExecutionRuntime,
  hydrateNexoraCanonicalExecutionRuntimeRecords,
  NEXORA_CANONICAL_EXECUTION_RUNTIME_SESSION_KEY,
  serializeNexoraCanonicalExecutionRuntimeState,
} from "@/app/lib/conversational-control/executiveExecutionRuntimeAdapter";
import type {
  NexoraCanonicalExecution,
  NexoraCanonicalExecutionRuntimeAdapter,
} from "@/app/lib/conversational-control/executiveExecutionRuntimeAdapter";
import { bootstrapCanonicalDecisionsFromFlowFixtures } from "@/app/lib/conversational-control/executiveDecisionStatusProjection";
import { createInitialNexoraMVPFlowDecisionRecords } from "@/app/lib/nex-mvp/nexoraMVPExecutiveFlowFixtures";
import type { ExecutiveQueueCategory } from "@/app/lib/spatial-presentation/executiveStageProductivityContract";
import {
  applyNexoraMVPPresentationDensity,
  applyNexoraMVPPresentationStateChange,
  completeNexoraMVPOperationPresentation,
  nexoraMVPAcceptedVisualPresentationChanged,
  deriveNexoraMVPPresentationViewModel,
  type NexoraMVPPresentationAvailableAction,
} from "@/app/lib/nex-mvp/nexoraMVPPresentationState";
import {
  applyNexoraMVPWorkspaceChangeToInteraction,
  deriveNexoraMVPSceneEnvironmentVisualState,
  deriveNexoraMVPWorkspacePresentation,
} from "@/app/lib/nex-mvp/nexoraMVPWorkspacePresentation";
import { ExecutiveContextBar } from "../exs1/shell/ExecutiveContextBar";
import { NexoraDeckSelector } from "./NexoraDeckSelector";
import { hydrateHostedDecks } from "@/app/lib/workspace-auth/hostedDeckClient";
import { hydrateHostedCanonicalObjects } from "@/app/lib/workspace-auth/hostedObjectClient";
import {
  confirmHostedLegacyBusinessRecords,
  hostedBusinessSaveMessage,
  hydrateHostedBusinessManagement,
} from "@/app/lib/workspace-auth/hostedBusinessClient";
import { NexoraManagerWorkspaceControl } from "./NexoraManagerWorkspaceControl";
import { ExecutiveEmptyState } from "../exs1/shell/ExecutiveEmptyState";
import { ExecutiveExplorerDrawer } from "../exs1/shell/ExecutiveExplorerDrawer";
import { ExecutiveFloatingPanel } from "../exs1/shell/ExecutiveFloatingPanel";
import { ExecutiveLeftNav } from "../exs1/shell/ExecutiveLeftNav";
import { ExecutiveStageFrame } from "../exs1/shell/ExecutiveStageFrame";
import { ExecutiveStatusBar } from "../exs1/shell/ExecutiveStatusBar";
import { ExecutiveTimelineDock } from "../exs1/shell/ExecutiveTimelineDock";
import { cockpit } from "../exs1/shell/executiveCockpitTheme";
import {
  applyResolvedUiThemeToDocument,
  getSystemPrefersDark,
  persistThemeMode,
  readStoredThemeMode,
  resolveThemeMode,
} from "@/app/lib/ui/nexoraUiTheme";
import { bindMediaQueryListener } from "@/app/lib/dom/domListenerLifecycle";
import {
  explorerTitle,
  navToExplorer,
  type ExecutiveAdvisorTab,
  type ExecutiveFloatingPanelKind,
  type ExecutiveNavId,
  type ExecutiveThemeMode,
  type ExecutiveTimelineLens,
} from "../exs1/shell/executiveCockpitTypes";
import { NexoraAdvisorInsightRegion } from "./NexoraAdvisorInsightRegion";
import { NexoraExecutiveFlowContextIndicator } from "./flow/NexoraExecutiveFlowContextIndicator";
import { NexoraFlowFloatingContent } from "./flow/NexoraFlowFloatingContent";
import { NexoraFlowJournalExplorer } from "./flow/NexoraFlowJournalExplorer";
import { NexoraStageMount } from "./NexoraStageMount";
import { NexoraCausalInvestigationView } from "./stage/NexoraCausalInvestigationView";
import { hostNmiLiveManagementIntelligence } from "@/app/lib/nmi/nmiLivePipeline";
import { projectStageProdLiveFoundation, stageProdRequestedVisualRemainsValid } from "@/app/lib/stage-prod/stageProdPublicIndex";
import {
  presentationByParticipantId,
  mapCapturedObservationsForTheatre,
  projectNexoraDecisionTheatreFoundation,
  type NexoraDecisionTheatreComparisonAuthority,
} from "@/app/lib/decision-theatre/nexoraDecisionTheatrePublicIndex.ts";
import {
  deriveNexoraDecisionTheatreDataObjectId,
  projectCsvImportAsDecisionTheatreDataObject,
} from "@/app/lib/decision-theatre/nexoraDecisionTheatreDataObjectProjection.ts";
import {
  projectNexoraDecisionTheatreDataObjectsToStage,
} from "@/app/lib/decision-theatre/nexoraDecisionTheatreDataObjectStageProjection.ts";
import {
  readStageDataSourceVisibility,
  writeStageDataSourceVisibility,
} from "@/app/lib/decision-theatre/stageDataSourceVisibility.ts";
import { stableVisibleStagePositions } from "@/app/lib/decision-theatre/stageCaptionScreenPlacement.ts";
import { answerNexoraDecisionTheatreDataObjectInquiry } from "@/app/lib/decision-theatre/nexoraDecisionTheatreDataObjectAdvisor.ts";
import { isStageMembershipQuestion } from "@/app/lib/manager-object/nexoraNxa5Fix4StageContextIntelligence.ts";
import { analyzeCsvSourceRemovalImpact } from "@/app/lib/data-reality/csvSourceRemovalImpact.ts";
import { answerCsvSourceRemovalInquiry } from "@/app/lib/data-reality/csvSourceRemovalAdvisor.ts";
import { listCapturedObservations } from "@/app/lib/executive-intelligence/nexoraLiveOutcomeObservationCapture.ts";
import { NexoraWorkspaceDialMount } from "./NexoraWorkspaceDialMount";
import { NexoraExecutiveDataExplorer } from "./data/NexoraExecutiveDataExplorer";
import { workspaceDataRailSelectableIds } from "./data/nexoraDataRailPresentation";
import { NexoraStageDataControl } from "./stage/NexoraStageDataControl";
import { NexoraAutomaticMonitoringCoordinator } from "./data/NexoraAutomaticMonitoringCoordinator";
import { NexoraExecutiveQueueOverlay } from "./stage/NexoraExecutiveQueueOverlay";
import { NexoraManagementLevelContextNav } from "./stage/NexoraManagementLevelContextNav";
import { composeNmiStageProjection } from "@/app/lib/nmi/nmiStageProjectionCompose.ts";
import { composeNmiLiveManagementLevels } from "@/app/lib/nmi/nmiLiveManagementLevelsCompose.ts";
import {
  NexoraDetailWorkspaceBoundary,
  NexoraWorkspaceRegionBoundary,
} from "./scene-org/NexoraWorkspaceRegionBoundary";
import { createSceneOrgCanonicalReference } from "@/app/lib/scene-org/sceneOrgRegionContract";
import { emptySceneOrgDetailReference, retainSceneOrgDetailReference } from "@/app/lib/scene-org/sceneOrgDetailWorkspaceContract";
import { listSupportedGroundedLearningForSubject } from "@/app/lib/executive-intelligence/nexoraGroundedLearningIntelligence";
import {
  collectLiveHistoricalObservations,
  historicalActivityEntry,
  historicalLensRange,
  historicalPresentationNavigationSubject,
  historicalPresentationRisk,
  readCanonicalHistoricalPresentation,
  selectTimelineCapturesForManagerWorkspace,
  selectTimelineRecordsForManagerWorkspace,
} from "@/app/lib/historical-truth/historicalTruthPresentation";
import {
  getLiveDataConnectionVersion,
  subscribeLiveDataConnections,
} from "@/app/lib/data-reality/liveDataConnectionStore";
import {
  allocateSceneOrgSavedSceneId,
  createSceneOrgSavedScene,
  resolveSceneOrgSavedSceneCaptureId,
  resolveSceneOrgSavedScene,
  sameSceneOrgSavedSceneCollection,
  type SceneOrgSavedScene,
} from "@/app/lib/scene-org/sceneOrgWorkspacePlacementContract";
import {
  loadSceneOrgSavedScenes,
  mergePersistSceneOrgSavedScenes,
  readSceneContentRevision,
  SAVED_SCENE_STALE_MESSAGE,
  persistSceneOrgSavedScenes,
  SCENE_ORG_SAVED_SCENE_DURABILITY_VERSION,
  SCENE_ORG_SAVED_SCENE_DURABILITY_BOUNDARY,
} from "@/app/lib/scene-org/sceneOrgSavedSceneDurability";
import {
  assessSceneOrgSavedSceneOpen,
  listSceneOrgSavedScenesForDeck,
  savedSceneNameTaken,
  savedSceneCurrentLayoutKey,
  savedSceneRecordLayoutKey,
  savedSceneSpatialLayoutKey,
  scenePresentationIsModified,
  selectAutomaticDefaultScene,
  type SavedScenePersistenceResult,
  listSceneOrgSavedScenesForManagerWorkspace,
  resolveDeckSavedSceneRestoration,
  resolveSceneOrgSavedSceneAccess,
  type SceneOrgSavedSceneAccessResolution,
} from "@/app/lib/scene-org/sceneOrgSavedSceneCollectionAccess";
import {
  applySceneOrgSavedSceneCollectionMutation,
  type SceneOrgSavedSceneCollectionMutation,
  type SceneOrgSavedSceneMutationResult,
} from "@/app/lib/scene-org/sceneOrgSavedSceneCollectionMutation";
import {
  captureSceneOrgSavedSceneSpatialState,
  EMPTY_SCENE_SPATIAL_POSITIONS,
  parseStagePlanePosition,
  resolveAuthorizedSceneSpatialPositions,
  SCENE_ORG_STAGE_NUDGE_STEP,
} from "@/app/lib/scene-org/sceneOrgSavedSceneSpatialState";
import {
  CAUSAL_INVESTIGATION_VIEW,
  DECISION_SOLAR_VIEW,
  MANAGEMENT_MAP_VIEW,
  ORGANIZATIONAL_SOLAR_VIEW,
  PERFORMANCE_SOLAR_VIEW,
  projectOrganizationalSolarLayout,
  STAGE_PRESENTATION_VIEW,
  type StagePresentationView,
} from "@/app/lib/scene-org/organizationalSolarView";
import {
  publishCausalInvestigationUiSelection,
  readCausalInvestigationUiSelection,
} from "@/app/lib/scene-org/causalInvestigationUiSession";
import {
  emptyDecisionSolarLayout,
  presentDecisionNodeForStage,
  projectDecisionSolar,
} from "@/app/lib/scene-org/decisionSolarProjection";
import {
  decisionDomainRevision,
  listDecisionGoals,
  listDecisionScenarios,
  listExecutionPlans,
  listManagerDecisions,
  subscribeDecisionDomain,
} from "@/app/lib/scene-org/canonicalDecisionDomain";
import {
  causalInvestigationRevision,
  subscribeCausalInvestigations,
} from "@/app/lib/scene-org/canonicalCausalInvestigationDomain";
import {
  planExecutivePresentationAction,
  routeExecutivePresentationActions,
  type ExecutiveActionResolutionContext,
} from "@/app/lib/nex-mvp/executiveActionRouting";
import { previewDecisionImpact } from "@/app/lib/scene-org/decisionImpactPreview";
import {
  analyzeCanonicalTopology,
  projectCanonicalTopology,
  type CanonicalTopologyType,
} from "@/app/lib/scene-org/canonicalTopologyEngine";
import {
  describeTopologyMembership,
  mergePresentationPositions,
} from "@/app/lib/scene-org/canonicalTopologyPresentation";
import { NexoraOrganizationalObjectControls } from "./stage/NexoraOrganizationalObjectControls";
import { NexoraDecisionDomainControls } from "./stage/NexoraDecisionDomainControls";
import { NexoraDecisionGoalStageCard } from "./stage/NexoraDecisionGoalStageCard";
import { NexoraStageIntelligenceNav } from "./stage/NexoraStageIntelligenceNav";
import { NexoraStageExecutiveToolbar } from "./stage/NexoraStageExecutiveToolbar";
import {
  applyExecutiveStagePresentationLayout,
  executiveStageFocusIds,
  executiveStageObjectMatchesQuery,
  projectExecutiveStageVisualLayout,
  resolveExecutiveStageObjectKpi,
  type ExecutiveStageLayoutId,
} from "@/app/lib/spatial-presentation/executiveStageObjectExperience";
import { NexoraExecutiveStageFooter } from "./stage/NexoraExecutiveStageFooter";
import {
  answerAdvisorManagementQuestion,
  projectAdvisorManagementSubject,
  readAdvisorGoalBrief,
  readAdvisorObjectBrief,
  readAdvisorProblemLinks,
  stampAdvisorTurnMessages,
  type AdvisorManagementSurface,
} from "@/app/lib/nex-mvp/nexoraAdvisorManagementContext";
import {
  deriveExecutiveManagementSubject,
  formatRelatedRecordAvailability,
  projectContextualWorkflow,
  resolveExecutiveManagementSubject,
  type ExecutiveManagementSubject,
} from "@/app/lib/scene-org/executiveManagementSubject";
import type { ManagementEntityType } from "@/app/lib/scene-org/managementEntityReference";
import { NexoraManagementContextBar } from "./NexoraManagementContextBar";
import { NexoraManagementMapView } from "./NexoraManagementMapView";
import { NexoraPerformanceSolarView } from "./NexoraPerformanceSolarView";
import { NexoraManagementAnalyzeView } from "./NexoraManagementAnalyzeView";
import { NexoraManagementTimelineView } from "./NexoraManagementTimelineView";
import { NexoraManagementDecisionView } from "./NexoraManagementDecisionView";
import { NexoraManagementExecutionView } from "./NexoraManagementExecutionView";
import { getWorkspaceById } from "@/app/lib/workspace/workspaceRegistryStore";
import { NexoraManagementWorkflowBar, type ExecutiveMasterWorkflowDestination } from "./problem/NexoraManagementWorkflowBar";
import { NexoraExecutiveGoalsPanel } from "./NexoraExecutiveGoalsPanel";
import { NexoraExecutiveOverviewBand } from "./NexoraExecutiveOverviewBand";
import type { ExecutiveOverviewKpiCard } from "@/app/lib/nex-mvp/nexoraExecutiveMasterOverview";
import { ProblemManagementWorkspace } from "./problem/ProblemManagementWorkspace";
import {
  canonicalObjectRevision,
  getCanonicalObject,
  listDeckCanonicalObjects,
  presentCanonicalObjectForStage,
  recoverCanonicalMutations,
  removeCanonicalObjectFromDeck,
  subscribeCanonicalObjects,
} from "@/app/lib/scene-org/canonicalObjectRegistry";
import {
  archiveCanonicalRelationship,
  canonicalRelationshipAuthorityStatus,
  canonicalRelationshipRevision,
  declareCanonicalRelationship,
  deleteCanonicalRelationship,
  editCanonicalRelationshipType,
  listCanonicalRelationships,
  resolveDeckRelationshipGraph,
  restoreCanonicalRelationship,
  subscribeCanonicalRelationships,
  type CanonicalRelationshipType,
} from "@/app/lib/scene-org/canonicalRelationshipGraph";
import { NexoraSavedSceneCollectionAccess } from "./NexoraSavedSceneCollectionAccess";
import {
  createSceneOrgRightPanelChromeState,
  updateSceneOrgRightPanelChrome,
} from "@/app/lib/scene-org/sceneOrgRightContextContract";
import {
  activateSceneOrgRightPackageTab,
  closeSceneOrgRightPackageTab,
  createEmptySceneOrgRightPackageTabSession,
  openSceneOrgRightPackageTab,
  retainSceneOrgRightPackageTabsInCatalog,
  syncSceneOrgRightSelectedObjectTab,
} from "@/app/lib/scene-org/sceneOrgRightPackageTabContract";

const DEFAULT_CONTEXT = Object.freeze({
  company: "Nexora",
  model: "Executive Model",
  pack: "Overview",
  liveStatus: "Local",
});

function applyInteractionToApplication(
  previous: ReturnType<typeof createInitialNexoraExecutiveShellApplicationState>,
  interaction: NexoraMVPObjectInteractionState,
) {
  const subjects = mapNexoraMVPInteractionStateToApplicationSubjects(interaction);
  return Object.freeze({
    ...previous,
    presentationState: interaction.presentationState,
    workspace: interaction.workspace,
    environmentIntent: interaction.environmentIntent,
    selectedSubject: subjects.selectedSubject,
    focusedSubject: subjects.focusedSubject,
    activeSurface: "stage" as const,
  });
}

/**
 * NEX-MVP:2 shell + NEX-MVP:8 executive flow integration.
 * Visible Executive Decision Environment composition root.
 *
 * P2:3 / P2:4 / P2:5 are sibling consumers of one shared P2:2 Runtime Reality
 * State. P2:6 converts P2:5 into Stage choreography; P2:7 reveals canonical
 * connections/context around the P2:6 anchor. Interaction remains independent
 * of business truth.
 */
const unresolvedWorkspaceAdvisorCatalog = createEmptyNexoraMVPObjectInteractionCatalog().objects;

export function NexoraExecutiveShell({
  datasetScenario = "baseline",
  entranceRequested = false,
  resetEntrance = false,
  deploymentMode = "local",
  session = ANONYMOUS_NEXORA_SESSION,
  authProvider = "none",
  authError = null,
  hostedWorkspaces = [],
  hostedWorkspaceStatus = "ready",
}: {
  readonly datasetScenario?: NexoraMVPDataRealityDatasetScenario;
  readonly entranceRequested?: boolean;
  readonly resetEntrance?: boolean;
  readonly deploymentMode?: NexoraDeploymentMode;
  readonly session?: NexoraClientSessionProjection;
  readonly authProvider?: NexoraAuthProviderId;
  readonly authError?: string | null;
  readonly hostedWorkspaces?: readonly HostedWorkspaceProjection[];
  readonly hostedWorkspaceStatus?: "ready" | "unavailable";
}) {
  bindNexoraAccountStorage({
    deploymentMode,
    userId: session.authenticated ? session.userId : null,
  });
  const accountStorageGeneration = nexoraAccountStorageGeneration();
  const [legacyOwnershipReview, setLegacyOwnershipReview] = useState(false);
  const [hostedSessionWatch, setHostedSessionWatch] = useState<HostedSessionWatch>(
    () => ({ state: "confirmed", userId: session.authenticated ? session.userId : null }),
  );
  const [hostedDeckStatus, setHostedDeckStatus] = useState<"ready" | "unavailable">("ready");
  const [hostedBusinessStatus, setHostedBusinessStatus] = useState<"ready" | "unavailable" | "legacy-pending" | "conflict">("ready");
  const [hostedBusinessNotice, setHostedBusinessNotice] = useState<string | null>(null);
  useEffect(() => {
    setLegacyOwnershipReview(
      deploymentMode === "hosted" && session.authenticated && legacyBusinessRecordsPresent(),
    );
  }, [deploymentMode, session.authenticated, session.userId]);
  useEffect(() => {
    if (deploymentMode !== "hosted" || typeof window === "undefined") return;
    publishHostedAccountEpoch();
    let stopped = false;
    const previousUserId = session.authenticated ? session.userId : null;
    const check = async () => {
      const watch = await readHostedSessionWatch(previousUserId);
      if (stopped) return;
      setHostedSessionWatch((current) => {
        if (current.state === watch.state && (watch.state !== "confirmed" || ("userId" in current && current.userId === watch.userId))) {
          return current;
        }
        return watch;
      });
      if (watch.state === "expired") {
        bindNexoraAccountStorage({ deploymentMode: "hosted", userId: null });
      }
      if (watch.state === "confirmed" && watch.userId && previousUserId && watch.userId !== previousUserId) {
        window.location.assign("/executive");
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === HOSTED_ACCOUNT_EPOCH_KEY) void check();
    };
    const onFocus = () => { void check(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    void check();
    return () => {
      stopped = true;
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [deploymentMode, session.authenticated, session.userId]);
  const shellIdentity = getNexoraExecutiveShellIdentity();
  const [application, setApplication] = useState(
    createInitialNexoraExecutiveShellApplicationState,
  );
  const [onStageSlot, setOnStageSlot] = useState<HTMLDivElement | null>(null);
  const [navigationSlot, setNavigationSlot] = useState<HTMLDivElement | null>(null);
  const [entranceSession, setEntranceSession] = useState<NexoraEntranceSession>(
    () => {
      const stored = entranceRequested
        ? readStoredEntranceIdentity()
        : null;
      const created = createNexoraEntranceSession({
        workspaceResolution: entranceRequested
          ? stored && !resetEntrance
            ? "returning-sufficient"
            : "first-time"
          : "existing-workspace",
        identity: stored,
        educationalReentry: Boolean(resetEntrance && entranceRequested),
      });
      return entranceRequested && created.workspaceResolution === "first-time"
        ? withActiveNexoraGuidedEntrance(created)
        : created;
    },
  );
  const [interaction, setInteraction] = useState(() => {
    const initial = createInitialNexoraMVPObjectInteractionState({
      workspace: application.workspace,
      presentationState: application.presentationState,
      environmentIntent: application.environmentIntent,
    });
    return isNexoraEntranceRestrained(entranceSession)
      ? applyEntranceCenterSubject(initial, entranceSession)
      : initial;
  });
  const [activeCsvImport, setActiveCsvImport] =
    useState<CsvCommittedImport | null>(null);
  const csvImportStoreVersion = useSyncExternalStore(
    subscribeCsvRealDataImports,
    getCsvRealDataImportVersion,
    () => 0,
  );
  const managementSubjectRevision = useSyncExternalStore(
    subscribeWorkspaceManagementSubjects,
    getWorkspaceManagementSubjectRevision,
    () => 0,
  );
  const liveDataStoreVersion = useSyncExternalStore(
    subscribeLiveDataConnections,
    getLiveDataConnectionVersion,
    () => 0,
  );
  const csvDurability = useSyncExternalStore(
    subscribeCsvDurabilityHealth,
    getCsvDurabilityHealth,
    () => "idle" as const,
  );
  const [csvHydrated, setCsvHydrated] = useState(false);
  const dataWorkspaceId = useSyncExternalStore(
    subscribeWorkspaceRegistry,
    readLiveExecutiveDataWorkspaceId,
    () => DEMO_WORKSPACE_ID,
  );
  const stageManagerWorkspaceId = useSyncExternalStore(
    subscribeWorkspaceRegistry,
    resolveStageActiveManagerWorkspaceId,
    () => null,
  );
  const storedDemoProfile = useSyncExternalStore(
    subscribeDemoProfile,
    readStoredDemoProfile,
    () => null,
  );
  const managerWorkspaceProjectionReady = useSyncExternalStore(
    subscribeWorkspaceRegistry,
    () => true,
    () => false,
  );
  const [workspaceAuthorityReady, setWorkspaceAuthorityReady] = useState(false);
  const deckRegistry = useSyncExternalStore(
    subscribeDeckRegistry,
    getDeckRegistrySnapshot,
    getDeckRegistrySnapshot,
  );
  const datasetReferenceSnapshot = useSyncExternalStore(
    subscribeDeckDatasetReferences,
    getDeckDatasetReferenceSnapshot,
    getDeckDatasetReferenceSnapshot,
  );
  const modernDemoActive = false && isDemoProfileId(storedDemoProfile) && dataWorkspaceId === DEMO_WORKSPACE_ID;
  const managerDecksEligible = managerDeckWorkspaceEligible(dataWorkspaceId);
  const activeDeckId = managerDecksEligible
    ? deckRegistry.workspaces[dataWorkspaceId]?.activeDeckId ?? NEXORA_EXECUTIVE_DECK_ID
    : deckIdentityForDemoProfile(dataWorkspaceId, storedDemoProfile)?.deckId ?? null;
  const registeredActiveDeckId = managerDecksEligible
    ? (deckRegistry.workspaces[dataWorkspaceId]?.decks.some((deck) => deck.deckId === activeDeckId && deck.status === "ACTIVE")
      ? activeDeckId
      : null)
    : activeDeckId;
  const deckStageUnassigned =
    managerDecksEligible && activeDeckId !== NEXORA_EXECUTIVE_DECK_ID;
  const permitProductFixtures =
    false &&
    workspaceAuthorityReady &&
    managerWorkspaceProjectionReady &&
    productFixturesPermittedForWorkspace(dataWorkspaceId) &&
    !modernDemoActive;
  const dataWorkspaceIdRef = useRef(dataWorkspaceId);
  dataWorkspaceIdRef.current = dataWorkspaceId;
  useLayoutEffect(() => {
    if (hostedManagerRegistryRecovery(deploymentMode) !== "contain") {
      recoverWorkspaceRegistryFromStorage();
    }
    recoverDeckRegistryFromStorage();
    recoverDeckDatasetReferencesFromStorage();
    setWorkspaceAuthorityReady(true);
    return installWorkspaceAuthorityStorageSync();
  }, [deploymentMode]);
  useEffect(() => {
    if (!workspaceAuthorityReady || !managerDecksEligible) return;
    if (deploymentMode === "hosted" && isCustomerHostedWorkspaceId(dataWorkspaceId)) {
      const generation = nexoraAccountStorageGeneration();
      void (async () => {
        const hydrated = await hydrateHostedDecks({
          workspaceId: dataWorkspaceId,
          generation,
          currentWorkspaceId: () => dataWorkspaceIdRef.current,
        });
        if (hydrated === "stale" || dataWorkspaceIdRef.current !== dataWorkspaceId) return;
        setHostedDeckStatus(hydrated === "unavailable" ? "unavailable" : "ready");
        if (hydrated === "installed" || hydrated === "schema-unavailable") {
          await coordinateWorkspaceMutation({ workspaceId: dataWorkspaceId }, () => {
            ensureManagerExecutiveDeck(dataWorkspaceId);
          });
        }
        const objectsHydrated = await hydrateHostedCanonicalObjects({
          workspaceId: dataWorkspaceId,
          generation,
          currentWorkspaceId: () => dataWorkspaceIdRef.current,
        });
        if (objectsHydrated === "stale" || dataWorkspaceIdRef.current !== dataWorkspaceId) return;
        const businessHydrated = await hydrateHostedBusinessManagement({
          workspaceId: dataWorkspaceId,
          generation,
          currentWorkspaceId: () => dataWorkspaceIdRef.current,
        });
        if (businessHydrated === "stale" || dataWorkspaceIdRef.current !== dataWorkspaceId) return;
        if (businessHydrated === "unavailable" || businessHydrated === "schema-unavailable") {
          setHostedBusinessStatus("unavailable");
          setHostedBusinessNotice(businessHydrated === "schema-unavailable"
            ? "Hosted business storage is not prepared yet."
            : "Hosted business records are temporarily unavailable.");
          return;
        }
        if (businessHydrated === "legacy-pending") {
          setHostedBusinessStatus("legacy-pending");
          setHostedBusinessNotice("Local KPI, Goal, or Problem records were found for this workspace. Confirm to save the approved records to Hosted storage.");
          return;
        }
        if (businessHydrated === "conflict") {
          setHostedBusinessStatus("conflict");
          setHostedBusinessNotice("Hosted records were kept. Local copies were not uploaded because a server record already exists.");
          return;
        }
        setHostedBusinessStatus("ready");
        setHostedBusinessNotice(null);
      })();
      return;
    }
    void coordinateWorkspaceMutation({ workspaceId: dataWorkspaceId }, () => {
      ensureManagerExecutiveDeck(dataWorkspaceId);
    });
  }, [workspaceAuthorityReady, managerDecksEligible, dataWorkspaceId, deploymentMode]);
  useEffect(() => {
    void coordinateCanonicalStoreMutation(() => {
      syncWorkspaceDeletionGuards();
    });
  }, [dataWorkspaceId]);
  useEffect(() => {
    setActiveCsvImport((current) => {
      if (!current || current.workspaceId !== dataWorkspaceId) return current ? null : current;
      if (
        modernDemoActive &&
        isDemoProfileId(storedDemoProfile) &&
        !current.importId.startsWith(demoProfileImportPrefix(storedDemoProfile))
      ) {
        return null;
      }
      return current;
    });
  }, [dataWorkspaceId, modernDemoActive, storedDemoProfile]);
  useEffect(() => {
    if (dataWorkspaceId !== BUSINESS_DEMO_WORKSPACE_ID) publishBusinessDemoActivation(null);
    if (false && dataWorkspaceId === BUSINESS_DEMO_WORKSPACE_ID) {
      let cancelled = false;
      let unbind: (() => void) | null = null;
      void (async () => {
        const report = await ensureBusinessDemoPackage();
        if (cancelled || dataWorkspaceIdRef.current !== BUSINESS_DEMO_WORKSPACE_ID) return;
        publishBusinessDemoActivation(report.status);
        setCsvHydrated(true);
        if (report.status === "loaded" || report.status === "already_present") {
          unbind = bindCsvRealDataImportDurabilityPersistence();
        }
      })();
      return () => {
        cancelled = true;
        unbind?.();
      };
    }
    if (hostedManagerRegistryRecovery(deploymentMode) === "contain") {
      let cancelled = false;
      if (isCustomerHostedWorkspaceId(dataWorkspaceId)) {
        setHostedManagerDataPhase("loading");
        releaseWorkspaceCsvAuthority(dataWorkspaceId);
        const startedGeneration = accountStorageGeneration;
        const startedUserId = session.userId;
        const stillCurrent = () => hostedResponseStillCurrent({
          startedGeneration,
          currentGeneration: nexoraAccountStorageGeneration(),
          startedWorkspaceId: dataWorkspaceId,
          currentWorkspaceId: dataWorkspaceIdRef.current,
          startedUserId,
          currentUserId: hostedAccountStorageUserId(),
        });
        void loadHostedManagerSnapshot(dataWorkspaceId, stillCurrent).then((phase) => {
          if (cancelled || phase === "stale" || !stillCurrent()) return;
          setHostedManagerDataPhase(phase);
          setCsvHydrated(true);
        }).catch(() => {
          if (cancelled || !stillCurrent()) return;
          releaseWorkspaceCsvAuthority(dataWorkspaceId);
          setHostedManagerDataPhase("error");
          setCsvHydrated(true);
        });
        return () => {
          cancelled = true;
        };
      }
      setHostedManagerDataPhase("idle");
      const binding = resolveLiveExecutiveDataWorkspace();
      const storedProfile = readStoredDemoProfile();
      const modernProfile = isDemoProfileId(storedProfile) && dataWorkspaceId === DEMO_WORKSPACE_ID;
      if (
        false &&
        modernProfile &&
        binding.workspaceId === dataWorkspaceId &&
        acceptNewManagerPersistenceWorkspaceId(binding.workspaceId)
      ) {
        if (storedProfile === PROJECT_DEMO_PROFILE_ID) {
          ensureProjectDemoPackage({ workspaceId: binding.workspaceId });
        } else if (storedProfile === MANUFACTURING_DEMO_PROFILE_ID) {
          ensureManufacturingDemoPackage({ workspaceId: binding.workspaceId });
        }
      } else if (
        false &&
        binding.demoBootstrapPermitted &&
        binding.workspaceId === dataWorkspaceId &&
        acceptNewManagerPersistenceWorkspaceId(binding.workspaceId)
      ) {
        retireAllDemoProfileImports(binding.workspaceId);
        ensureCsvMvpDemoBootstrap({ workspaceId: binding.workspaceId });
      }
      setCsvHydrated(true);
      return;
    }
    if (hostedManagerRegistryRecovery(deploymentMode) !== "contain") {
      recoverWorkspaceRegistryFromStorage();
    }
    let cancelled = false;
    let unbind: (() => void) | null = null;
    void (async () => {
      await recoverCsvRealDataImportDurabilityBrowser();
      if (cancelled) return;
      const binding = resolveLiveExecutiveDataWorkspace();
      if (isRealManagerWorkspaceId(binding.workspaceId)) {
        await persistCsvRealDataImportDurabilityBrowser();
        if (cancelled) return;
        setCsvHydrated(true);
        unbind = bindCsvRealDataImportDurabilityPersistence();
        return;
      }
      const storedProfile = readStoredDemoProfile();
      const modernProfile =
        isDemoProfileId(storedProfile) && dataWorkspaceId === DEMO_WORKSPACE_ID;
      if (
        false &&
        modernProfile &&
        binding.workspaceId === dataWorkspaceId &&
        acceptNewManagerPersistenceWorkspaceId(binding.workspaceId)
      ) {
        if (storedProfile === PROJECT_DEMO_PROFILE_ID) {
          ensureProjectDemoPackage({ workspaceId: binding.workspaceId });
        } else if (storedProfile === MANUFACTURING_DEMO_PROFILE_ID) {
          ensureManufacturingDemoPackage({ workspaceId: binding.workspaceId });
        }
      } else if (
        false &&
        binding.demoBootstrapPermitted &&
        binding.workspaceId === dataWorkspaceId &&
        acceptNewManagerPersistenceWorkspaceId(binding.workspaceId)
      ) {
        retireAllDemoProfileImports(binding.workspaceId);
        ensureCsvMvpDemoBootstrap({ workspaceId: binding.workspaceId });
      }
      await persistCsvRealDataImportDurabilityBrowser();
      if (cancelled) return;
      setCsvHydrated(true);
      unbind = bindCsvRealDataImportDurabilityPersistence();
    })();
    return () => {
      cancelled = true;
      unbind?.();
    };
  }, [accountStorageGeneration, dataWorkspaceId, deploymentMode, session.userId, storedDemoProfile]);
  const committedCsvImports = useMemo(
    () => {
      const imports = listCsvRealDataImports(dataWorkspaceId);
      if (!modernDemoActive || !isDemoProfileId(storedDemoProfile)) return imports;
      const prefix = demoProfileImportPrefix(storedDemoProfile);
      return imports.filter((entry) => entry.importId.startsWith(prefix));
    },
    [csvImportStoreVersion, dataWorkspaceId, modernDemoActive, storedDemoProfile],
  );
  const csvDataObjects = useMemo(
    () => committedCsvImports.map(projectCsvImportAsDecisionTheatreDataObject),
    [committedCsvImports],
  );
  const stageCommittedDatasets = useMemo(
    () => committedCsvImports.map((dataset) => ({
      sourceContextId: dataset.sourceContextId,
      fileName: dataset.prepared.fileName,
    })),
    [committedCsvImports],
  );
  const deckStageProjection = useMemo(() => {
    if (!managerDecksEligible || activeDeckId == null) {
      return resolveDeckStageProjection({
        workspaceId: dataWorkspaceId,
        deck: null,
        references: [],
        datasets: [],
      });
    }
    const record = deckRegistry.workspaces[dataWorkspaceId]?.decks.find((entry) => entry.deckId === activeDeckId) ?? null;
    const references = datasetReferenceSnapshot.references.filter(
      (reference) => reference.workspaceId === dataWorkspaceId && reference.deckId === activeDeckId,
    );
    const datasets = references.map((reference) => {
      if (!csvHydrated) {
        return Object.freeze({
          workspaceId: dataWorkspaceId,
          datasetId: reference.datasetId,
          availability: "loading" as const,
          contentRevision: null,
        });
      }
      const imported = committedCsvImports.find(
        (entry) => entry.workspaceId === dataWorkspaceId && entry.sourceContextId === reference.datasetId,
      );
      if (!imported) {
        return Object.freeze({
          workspaceId: dataWorkspaceId,
          datasetId: reference.datasetId,
          availability: "missing" as const,
          contentRevision: null,
        });
      }
      return Object.freeze({
        workspaceId: imported.workspaceId,
        datasetId: imported.sourceContextId,
        availability: "loaded" as const,
        contentRevision: imported.importId,
      });
    });
    return resolveDeckStageProjection({
      workspaceId: dataWorkspaceId,
      deck: record == null ? null : Object.freeze({
        deckId: record.deckId,
        workspaceId: record.workspaceId,
        status: record.status,
      }),
      references,
      datasets,
    });
  }, [
    activeDeckId,
    committedCsvImports,
    csvHydrated,
    dataWorkspaceId,
    datasetReferenceSnapshot,
    deckRegistry,
    managerDecksEligible,
  ]);
  const canonicalObjectRevisionValue = useSyncExternalStore(
    subscribeCanonicalObjects,
    canonicalObjectRevision,
    () => 0,
  );
  useEffect(() => {
    recoverCanonicalMutations();
  }, []);
  const deckOrganizationalObjects = useMemo(() => {
    if (!managerDecksEligible || activeDeckId == null) return [];
    return listDeckCanonicalObjects(dataWorkspaceId, activeDeckId);
  }, [activeDeckId, canonicalObjectRevisionValue, dataWorkspaceId, managerDecksEligible]);
  const organizationalStageObjects = useMemo(
    () => deckOrganizationalObjects.map(presentCanonicalObjectForStage),
    [deckOrganizationalObjects],
  );
  const authorizedCanonicalObjectIds = useMemo(() => Object.freeze([
    ...deckStageProjection.objects.map((object) => object.identity.objectId),
    ...deckOrganizationalObjects.map((object) => object.canonicalObjectId),
  ]), [deckOrganizationalObjects, deckStageProjection.objects]);
  const deckStageCatalogMode = resolveDeckStageCatalogMode({
    eligible: managerDecksEligible,
    projection: deckStageProjection,
    organizationalObjectCount: deckOrganizationalObjects.length,
  });
  const [activeLiveObservation, setActiveLiveObservation] =
    useState<NexoraLiveCommittedObservation | null>(null);
  const [sourceAdvisorContext, setSourceAdvisorContext] =
    useState<ExecutiveSourceAdvisorContext | null>(null);
  const activeCsvDataset = activeCsvImport?.prepared.handoff?.dataset;
  const activeSourceDataset = activeLiveObservation?.handoff.dataset ?? activeCsvDataset;

  const experienceContext = resolveExecutiveExperienceContext(entranceSession);

  const dataRealityExperience = useMemo(() => {
    void csvImportStoreVersion;
    const restrained = isNexoraEntranceRestrained(entranceSession);
    const result = resolveNexoraMVPDataRealityAwareStageExperience({
      datasetScenario,
      ...(activeSourceDataset ? { dataset: activeSourceDataset } : {}),
      ...(permitProductFixtures
        ? {}
          : false && dataWorkspaceId === BUSINESS_DEMO_WORKSPACE_ID
          ? {
              baseCatalog: createEmptyNexoraMVPObjectInteractionCatalog(),
              suppressUnownedDemoDataset: true as const,
            }
          : modernDemoActive
          ? (() => {
              const demoStage = resolveActiveDemoProfileStageMaterials();
              return demoStage
                ? {
                    baseCatalog: demoStage.catalog,
                    dataset: demoStage.dataset,
                  }
                : {
                    baseCatalog: createEmptyNexoraMVPObjectInteractionCatalog(),
                    suppressUnownedDemoDataset: true as const,
                  };
            })()
          : {
              baseCatalog: createEmptyNexoraMVPObjectInteractionCatalog(),
              suppressUnownedDemoDataset: true,
            }),
      focusedObjectId: interaction.focusedSubject?.id,
      selectedObjectId: interaction.selectedSubject?.id,
      selectedObjectIds: interaction.selectedSubject
        ? [interaction.selectedSubject.id]
        : undefined,
      currentWorkspace: interaction.workspace,
      presentationState: interaction.presentationState,
      requestedIntent: "investigate",
      ...(restrained
        ? {
            baseCatalog: projectNexoraEntranceCatalog(entranceSession),
          }
        : {}),
    });
    const stageResult = restrained
      ? Object.freeze({
          ...result,
          catalog: stabilizeEntranceCatalog(result.catalog),
        })
      : result;
    const stageCatalog = deckStageUnassigned
      ? createEmptyNexoraMVPObjectInteractionCatalog()
      : stageResult.catalog;
    const catalog = permitProductFixtures || modernDemoActive || dataWorkspaceId === BUSINESS_DEMO_WORKSPACE_ID || !activeDeckId
      ? stageCatalog
      : catalogWithVisibleManagementSubjects(stageCatalog, dataWorkspaceId, activeDeckId);
    return Object.freeze({
      ...stageResult,
      catalog,
    });
  }, [
    datasetScenario,
    activeSourceDataset,
    interaction.focusedSubject?.id,
    interaction.selectedSubject,
    interaction.workspace,
    interaction.presentationState,
    entranceSession,
    permitProductFixtures,
    modernDemoActive,
    dataWorkspaceId,
    csvImportStoreVersion,
    deckStageUnassigned,
    activeDeckId,
    managementSubjectRevision,
  ]);

  const observedWorkspaceId = useRef<string | null>(null);
  useEffect(() => {
    if (!workspaceAuthorityReady) return;
    const previousWorkspaceId = observedWorkspaceId.current;
    observedWorkspaceId.current = dataWorkspaceId;
    if (previousWorkspaceId == null || previousWorkspaceId === dataWorkspaceId) return;
    setInteraction((current) =>
      alignExecutiveInteractionToCatalog(current, dataRealityExperience.catalog),
    );
  }, [workspaceAuthorityReady, dataWorkspaceId, dataRealityExperience.catalog]);

  const observedDemoProfile = useRef<string | null>(null);
  useEffect(() => {
    if (!workspaceAuthorityReady) return;
    const previousProfile = observedDemoProfile.current;
    observedDemoProfile.current = storedDemoProfile;
    if (previousProfile == null || previousProfile === storedDemoProfile) return;
    const materials =
      dataWorkspaceId === BUSINESS_DEMO_WORKSPACE_ID
        ? resolveBusinessDemoStageMaterials()
        : resolveActiveDemoProfileStageMaterials();
    setInteraction((current) =>
      alignExecutiveInteractionToCatalog(
        current,
        materials?.catalog ?? createEmptyNexoraMVPObjectInteractionCatalog(),
      ),
    );
  }, [workspaceAuthorityReady, storedDemoProfile, dataWorkspaceId]);

  const stageCatalogKey = [
    ...dataRealityExperience.catalog.objects.map((object) => object.id),
    ...authorizedCanonicalObjectIds,
  ].join("\0");

  const dataRealityAdvisorExperience = useMemo(
    () =>
      resolveNexoraMVPDataRealityAwareAdvisorExperience({
        runtimeState: dataRealityExperience.runtimeState,
        focusedObjectId: interaction.focusedSubject?.id,
        selectedObjectId: interaction.selectedSubject?.id,
        presentationState: interaction.presentationState,
        workspace: interaction.workspace,
      }),
    [
      dataRealityExperience.runtimeState,
      interaction.focusedSubject?.id,
      interaction.selectedSubject?.id,
      interaction.presentationState,
      interaction.workspace,
    ],
  );

  const dataRealityFocusAttentionExperience = useMemo(
    () =>
      resolveNexoraMVPDataRealityAwareFocusAttentionExperience({
        runtimeState: dataRealityExperience.runtimeState,
        focusedObjectId: interaction.focusedSubject?.id,
        selectedObjectId: interaction.selectedSubject?.id,
        presentationState: interaction.presentationState,
        workspace: interaction.workspace,
        mode: interaction.mode,
      }),
    [
      dataRealityExperience.runtimeState,
      interaction.focusedSubject?.id,
      interaction.selectedSubject?.id,
      interaction.presentationState,
      interaction.workspace,
      interaction.mode,
    ],
  );

  const dataRealitySceneChoreography = useMemo(() => {
    const stageObjects = dataRealityExperience.catalog.objects.map((entry) =>
      Object.freeze({ objectId: entry.id }),
    );
    const relationships = dataRealityExperience.catalog.relationships.map(
      (entry) =>
        Object.freeze({
          id: entry.id,
          sourceId: entry.sourceId,
          targetId: entry.targetId,
        }),
    );
    return resolveNexoraMVPDataRealityAwareSceneChoreography({
      focusAttention: dataRealityFocusAttentionExperience.focusAttention,
      stageObjects,
      relationships,
      presentationState: interaction.presentationState,
      workspace: interaction.workspace,
      mode: interaction.mode,
    });
  }, [
    dataRealityExperience.catalog,
    dataRealityFocusAttentionExperience.focusAttention,
    interaction.presentationState,
    interaction.workspace,
    interaction.mode,
  ]);

  const dataRealityConnectionsContext = useMemo(() => {
    const relationships = dataRealityExperience.catalog.relationships.map(
      (entry) =>
        Object.freeze({
          id: entry.id,
          sourceId: entry.sourceId,
          targetId: entry.targetId,
        }),
    );
    const contextLinks = dataRealityExperience.catalog.contextLinks.map(
      (entry) =>
        Object.freeze({
          id: entry.id,
          objectId: entry.objectId,
          contextId: entry.contextId,
          relation: entry.relation,
        }),
    );
    const contextSubjects = dataRealityExperience.catalog.contextSubjects.map(
      (entry) =>
        Object.freeze({
          id: entry.id,
          kind: entry.kind,
          label: entry.label,
        }),
    );
    return resolveNexoraMVPDataRealityAwareConnectionsContext({
      choreography: dataRealitySceneChoreography.choreography,
      relationships,
      contextLinks,
      contextSubjects,
      presentationState: interaction.presentationState,
      workspace: interaction.workspace,
      mode: interaction.mode,
    });
  }, [
    dataRealityExperience.catalog,
    dataRealitySceneChoreography.choreography,
    interaction.presentationState,
    interaction.workspace,
    interaction.mode,
  ]);

  const [flowDomain, setFlowDomain] = useState(() =>
    permitProductFixtures
      ? createInitialNexoraMVPFlowDomainState()
      : createEmptyNexoraMVPFlowDomainState(),
  );
  const [theme, setThemeState] = useState<ExecutiveThemeMode>("night");
  const [prefersDark, setPrefersDark] = useState(false);

  useLayoutEffect(() => {
    const stored = readStoredThemeMode();
    const dark = getSystemPrefersDark();
    setThemeState(stored);
    setPrefersDark(dark);
    applyResolvedUiThemeToDocument(resolveThemeMode(stored, dark));
  }, []);

  useEffect(() => {
    if (theme !== "auto") return undefined;
    return bindMediaQueryListener(
      "(prefers-color-scheme: dark)",
      (event) => {
        setPrefersDark(event.matches);
        applyResolvedUiThemeToDocument(resolveThemeMode("auto", event.matches));
      },
      {
        component: "NexoraExecutiveShell",
        elementId: "prefers-color-scheme: dark",
        eventType: "change",
      },
    );
  }, [theme]);

  const setTheme = useCallback((next: ExecutiveThemeMode) => {
    setThemeState(next);
    persistThemeMode(next);
    applyResolvedUiThemeToDocument(
      resolveThemeMode(next, getSystemPrefersDark()),
    );
  }, []);

  const resolvedUiTheme = resolveThemeMode(theme, prefersDark);
  const [activeNav, setActiveNav] = useState<ExecutiveNavId>("Home");
  const [sidebarFocus, setSidebarFocus] = useState<"home" | "goals" | "timeline" | "data" | "objects" | "settings" | null>("home");
  const [deckOpenRequest, setDeckOpenRequest] = useState(0);
  const [nmiPanelOpen, setNmiPanelOpen] = useState(false);
  const [detailLaunchReference, setDetailLaunchReference] =
    useState<ReturnType<typeof createSceneOrgCanonicalReference> | null>(null);
  const [rightPanelChrome, setRightPanelChrome] = useState(
    createSceneOrgRightPanelChromeState,
  );
  const [savedScenes, setSavedScenes] = useState<readonly SceneOrgSavedScene[]>(
    Object.freeze([]),
  );
  const [savedSceneConflict, setSavedSceneConflict] = useState<string | null>(null);
  const [sceneSavedNotice, setSceneSavedNotice] = useState(false);
  const [leavePrompt, setLeavePrompt] = useState<null | {
    title: string;
    afterSave: "continue" | "stay";
    commit: () => void;
  }>(null);
  const defaultRestoreContextRef = useRef<string | null>(null);
  const explicitSceneRequestRef = useRef(false);
  const [savedSceneReload, setSavedSceneReload] = useState(0);
  const savedScenesRef = useRef(savedScenes);
  savedScenesRef.current = savedScenes;
  const sceneSaveOutcomeRef = useRef<SavedScenePersistenceResult | null>(null);
  const managerSavedScenes = useMemo(() => {
    if (!managerDecksEligible) {
      return listSceneOrgSavedScenesForManagerWorkspace(savedScenes, dataWorkspaceId);
    }
    const record = deckRegistry.workspaces[dataWorkspaceId]?.decks.find(
      (entry) => entry.deckId === activeDeckId,
    ) ?? null;
    return listSceneOrgSavedScenesForDeck(
      savedScenes,
      dataWorkspaceId,
      activeDeckId ?? "",
      record?.status === "ACTIVE" ? "ACTIVE" : record ? "ARCHIVED" : "missing",
    );
  }, [activeDeckId, dataWorkspaceId, deckRegistry, managerDecksEligible, savedScenes, storedDemoProfile]);
  const [savedSceneHydration, setSavedSceneHydration] = useState<Readonly<{
    status: "pending" | "loaded" | "empty" | "unavailable" | "invalid" | "incompatible";
    rejectedRecords: number;
  }>>({ status: "pending", rejectedRecords: 0 });
  const [hostedOperationalPhase, setHostedOperationalPhase] = useState<"idle" | "ready" | "error">("idle");
  const hostedOperationalApplyRef = useRef(false);
  useEffect(() => {
    if (deploymentMode === "hosted") return;
    const loaded = loadSceneOrgSavedScenes();
    savedScenesRef.current = loaded.scenes;
    setSavedScenes(loaded.scenes);
    setSavedSceneHydration({
      status: loaded.status,
      rejectedRecords: loaded.rejectedRecords,
    });
    if (loaded.status === "invalid" || loaded.status === "incompatible" || loaded.rejectedRecords > 0) {
      console.info(
        `Saved Scene durability rejected ${loaded.rejectedRecords} record(s): ${loaded.status}.`,
      );
    }
  }, [deploymentMode, savedSceneReload]);
  const [activeSavedSceneId, setActiveSavedSceneId] = useState<string | null>(null);
  const [savedSceneAccessResolution, setSavedSceneAccessResolution] =
    useState<SceneOrgSavedSceneAccessResolution | null>(null);
  const [savedSceneMutation, setSavedSceneMutation] =
    useState<SceneOrgSavedSceneMutationResult | null>(null);
  const [savedSceneRestoration, setSavedSceneRestoration] = useState<Readonly<{
    sceneId: string;
    status:
      | "resolved-current-canonical-subject"
      | "no-canonical-reference"
      | "canonical-subject-missing";
    requestedCanonicalId: string | null;
    restoredCanonicalId: string | null;
    requestedPresentationDepth: NexoraMVPPresentationState;
    resolvedPresentationDepth: NexoraMVPPresentationState;
    truthSource: "current-canonical-authorities";
    unavailableIds?: readonly string[];
  }> | null>(null);
  const [sceneSpatialSession, setSceneSpatialSession] = useState<{
    workspaceId: string;
    deckId: string | null;
    demoProfileId: "manufacturing" | "project" | null;
    positions: Readonly<Record<string, { readonly x: number; readonly y: number }>>;
    manualIds: readonly string[];
  }>({
    workspaceId: "",
    deckId: null,
    demoProfileId: null,
    positions: {},
    manualIds: [],
  });
  const spatialContextDeckId = managerDecksEligible ? activeDeckId : null;
  const spatialContextDemo =
    !managerDecksEligible &&
    dataWorkspaceId === DEMO_WORKSPACE_ID &&
    (storedDemoProfile === "manufacturing" || storedDemoProfile === "project")
      ? storedDemoProfile
      : null;
  const sceneSpatialPositions =
    sceneSpatialSession.workspaceId === dataWorkspaceId &&
    sceneSpatialSession.deckId === spatialContextDeckId &&
    (sceneSpatialSession.demoProfileId ?? null) === spatialContextDemo
      ? sceneSpatialSession.positions
      : EMPTY_SCENE_SPATIAL_POSITIONS;
  const spatialEpoch = `${dataWorkspaceId}|${spatialContextDeckId ?? ""}|${spatialContextDemo ?? ""}`;
  const [stageViewSession, setStageViewSession] = useState<{
    workspaceId: string;
    deckId: string | null;
    demoProfileId: "manufacturing" | "project" | null;
    view: StagePresentationView;
  }>({
    workspaceId: "",
    deckId: null,
    demoProfileId: null,
    view: STAGE_PRESENTATION_VIEW,
  });
  const stageView =
    stageViewSession.workspaceId === dataWorkspaceId &&
    stageViewSession.deckId === spatialContextDeckId &&
    (stageViewSession.demoProfileId ?? null) === spatialContextDemo
      ? stageViewSession.view
      : STAGE_PRESENTATION_VIEW;
  const domainFocusBoundary = `${dataWorkspaceId}\0${activeDeckId ?? ""}`;
  const [domainFocus, setDomainFocus] = useState<{ boundary: string; recordId: string } | null>(null);
  const activeDomainFocus = domainFocus?.boundary === domainFocusBoundary ? domainFocus : null;
  const topologyContextKey = `${dataWorkspaceId}:${spatialContextDeckId ?? ""}`;
  const [topologySelection, setTopologySelection] = useState<{
    key: string;
    type: CanonicalTopologyType | null;
    hierarchy: boolean;
    revalidation: "match" | "fallback" | "none";
  }>({ key: "", type: null, hierarchy: false, revalidation: "none" });
  const selectedTopology = topologySelection.key === topologyContextKey ? topologySelection.type : null;
  const [stageLayout, setStageLayout] = useState<ExecutiveStageLayoutId>("automatic");
  const [stageFocusActive, setStageFocusActive] = useState(false);
  const [stagePresentationActive, setStagePresentationActive] = useState(false);
  const [stageSearchQuery, setStageSearchQuery] = useState("");
  const [stageObjectFilter, setStageObjectFilter] = useState<"all" | "attention" | "missing-evidence">("all");
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (stageFocusActive) {
        setStageFocusActive(false);
        return;
      }
      if (stagePresentationActive) {
        setStagePresentationActive(false);
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stageFocusActive, stagePresentationActive]);
  const selectedTopologyHierarchy = topologySelection.key === topologyContextKey && topologySelection.hierarchy;
  const topologyRevalidation = topologySelection.key === topologyContextKey ? topologySelection.revalidation : "none";
  useEffect(() => {
    if (savedSceneHydration.status === "pending") return;
    if (
      activeSavedSceneId != null &&
      !managerSavedScenes.some((scene) => scene.sceneId === activeSavedSceneId)
    ) {
      setActiveSavedSceneId(null);
      setSavedSceneRestoration(null);
      setSceneSavedNotice(false);
    }
  }, [activeSavedSceneId, managerSavedScenes, savedSceneHydration.status]);
  const [explorerWidth, setExplorerWidth] = useState(300);
  const [advisorTab, setAdvisorTab] = useState<ExecutiveAdvisorTab>("Assist");
  const [masterDestination, setMasterDestination] = useState<ExecutiveMasterWorkflowDestination>("overview");
  const managementSubjectBoundary = `${dataWorkspaceId}\0${activeDeckId ?? ""}`;
  const [managementSubjectSession, setManagementSubjectSession] = useState<{
    boundary: string;
    explicit: { entityType: ManagementEntityType; canonicalId: string } | null;
    history: readonly { entityType: ManagementEntityType; canonicalId: string }[];
  }>({ boundary: "", explicit: null, history: [] });
  const managementSubjectRef = useRef<ExecutiveManagementSubject | null>(null);
  const [inspectedManagementRecord, setInspectedManagementRecord] = useState<{
    boundary: string;
    entityType: ManagementEntityType;
    canonicalId: string;
  } | null>(null);
  const [selectedOverviewKpi, setSelectedOverviewKpi] = useState<ExecutiveOverviewKpiCard | null>(null);
  const [problemAdvisorContext, setProblemAdvisorContext] = useState<{
    readonly workspaceId: string;
    readonly deckId: string | null;
    readonly pending: number;
    readonly active: number;
    readonly history: number;
    readonly selected: { readonly id: string; readonly title: string; readonly status: string } | null;
  } | null>(null);
  const advisorVisibleSubjectRef = useRef<{ id: string; title: string; canonicalObjectId: string | null } | null>(null);
  const analyticalSelectedSourceRef = useRef<string | null>(null);
  const retainedParetoRef = useRef<
    import("@/app/lib/director/nexoParetoDirectorPresentation").NexoParetoDirectorPresentation | null
  >(null);
  const [objectAdvisorSelection, setObjectAdvisorSelection] = useState<string | null>(null);
  const [packageTabSession, setPackageTabSession] = useState(
    createEmptySceneOrgRightPackageTabSession,
  );
  const selectAdvisorTab = useCallback((nextTab: ExecutiveAdvisorTab) => {
    setAdvisorTab(nextTab);
    setPackageTabSession((session) =>
      activateSceneOrgRightPackageTab(
        session,
        nextTab === "Insight" ? "details" : "advisor",
      ),
    );
  }, []);
  useEffect(() => {
    if (!workspaceAuthorityReady) return;
    const catalogIds = stageCatalogKey.length === 0 ? [] : stageCatalogKey.split("\0");
    setPackageTabSession((session) =>
      retainSceneOrgRightPackageTabsInCatalog(session, {
        workspaceId: dataWorkspaceId,
        demoProfileId: storedDemoProfile,
        deckId: activeDeckId,
        catalogObjectIds: catalogIds,
      }),
    );
    setInteraction((current) => {
      const next = alignExecutiveInteractionToCatalog(current, dataRealityExperience.catalog);
      if (next !== current) {
        setApplication((app) => applyInteractionToApplication(app, next));
      }
      return next;
    });
    setSourceAdvisorContext((current) => {
      if (current == null || current.workspaceId !== dataWorkspaceId) {
        return current == null ? current : null;
      }
      const activeSourceIds = new Set(committedCsvImports.map((entry) => entry.sourceContextId));
      if (current.sourceIds.some((id) => !activeSourceIds.has(id))) return null;
      if (
        current.affectedStageObjectIds.length > 0 &&
        current.affectedStageObjectIds.every((id) => !catalogIds.includes(id))
      ) {
        return null;
      }
      return current;
    });
  }, [workspaceAuthorityReady, dataWorkspaceId, storedDemoProfile, activeDeckId, stageCatalogKey, committedCsvImports, dataRealityExperience.catalog]);
  useEffect(() => {
    if (!managerDecksEligible || activeDeckId == null) return;
    const allowed = new Set(listManagerDeckDatasetIds(dataWorkspaceId, activeDeckId));
    setSourceAdvisorContext((current) => {
      if (current == null) return current;
      if (current.workspaceId !== dataWorkspaceId) return null;
      if (current.sourceIds.length === 0 || current.sourceIds.every((id) => allowed.has(id))) return current;
      return null;
    });
  }, [managerDecksEligible, activeDeckId, dataWorkspaceId, datasetReferenceSnapshot]);
  useEffect(() => {
    const projectionReady = !managerDecksEligible || (csvHydrated && deckStageProjection.status !== "loading");
    const objectIds = managerDecksEligible
      ? (projectionReady ? authorizedCanonicalObjectIds : deckOrganizationalObjects.map((object) => object.canonicalObjectId))
      : csvDataObjects.map((entry) => entry.id);
    setSelectedDataObjectId((current) => retainDeckStageSelection(current, objectIds));
    setSelectedOverviewKpi((current) => {
      if (!current) return current;
      return objectIds.includes(current.canonicalObjectId) ? current : null;
    });
    setObjectKpiFocus((current) => {
      if (!current) return current;
      return objectIds.includes(current.canonicalObjectId) ? current : null;
    });
  }, [activeDeckId, authorizedCanonicalObjectIds, csvDataObjects, csvHydrated, dataWorkspaceId, deckOrganizationalObjects, deckStageProjection, managerDecksEligible]);
  const [timelineLens, setTimelineLens] =
    useState<ExecutiveTimelineLens>("week");
  const [selectedPackId, setSelectedPackId] = useState<string | null>(null);
  const [selectedJournalId, setSelectedJournalId] = useState<string | null>(
    null,
  );
  const [floatingKind, setFloatingKind] =
    useState<ExecutiveFloatingPanelKind>(null);
  const [selectedDataObjectId, setSelectedDataObjectId] = useState<string | null>(null);
  const [objectKpiFocus, setObjectKpiFocus] = useState<Readonly<{ canonicalObjectId: string; request: number }> | null>(null);
  const [stagedDataObjectIds, setStagedDataObjectIds] = useState<readonly string[]>(Object.freeze([]));
  const [csvRemovalReviewSourceId, setCsvRemovalReviewSourceId] = useState<string | null>(null);
  const [dataRailSelectedSourceId, setDataRailSelectedSourceId] = useState<string | null>(null);
  useEffect(() => {
    const sourceIds = workspaceDataRailSelectableIds({
      committedSourceIds: committedCsvImports.map((entry) => entry.sourceContextId),
      pendingCandidateIds: listCsvImportCandidates(dataWorkspaceId).map((entry) => entry.candidateId),
    });
    const catalogIds = stageCatalogKey.length === 0 ? [] : stageCatalogKey.split("\0");
    setDataRailSelectedSourceId((current) => retainDeckStageSelection(current, sourceIds));
    setActiveLiveObservation((current) =>
      current == null || current.workspaceId === dataWorkspaceId ? current : null,
    );
    setDetailLaunchReference((current) => {
      if (current == null) return current;
      if (current.kind === "data-source") return retainSceneOrgDetailReference(current, sourceIds);
      if (managerDecksEligible && (!csvHydrated || deckStageProjection.status === "loading")) return current;
      return retainSceneOrgDetailReference(current, catalogIds);
    });
  }, [committedCsvImports, csvHydrated, dataWorkspaceId, deckStageProjection.status, managerDecksEligible, stageCatalogKey]);

  // CC:5/CC:7 — conversational history stays inside the management scope that produced it.
  const advisorManagementScopeRef = useRef("");
  const latestAskedSubjectRef = useRef<NexoraRuntimeSubjectReference | null>(null);
  const [advisorMessageLog, setAdvisorMessageLog] = useState<
    readonly ScopedAdvisorRecord<NexoraConversationalMessage>[]
  >(Object.freeze([]));
  const writeAdvisorMessages = useCallback(
    (
      scope: string,
      update:
        | readonly NexoraConversationalMessage[]
        | ((current: readonly NexoraConversationalMessage[]) => readonly NexoraConversationalMessage[]),
    ) => {
      setAdvisorMessageLog((log) => {
        const visible = advisorMessagesForScope(log, scope);
        const next = typeof update === "function" ? update(visible) : update;
        return replaceAdvisorMessagesForScope(log, scope, next);
      });
    },
    [],
  );
  const setConversationalMessages = useCallback(
    (
      update:
        | readonly NexoraConversationalMessage[]
        | ((current: readonly NexoraConversationalMessage[]) => readonly NexoraConversationalMessage[]),
    ) => {
      writeAdvisorMessages(advisorManagementScopeRef.current, update);
    },
    [writeAdvisorMessages],
  );
  const guidedIntroSeededRef = useRef(false);
  useEffect(() => {
    if (guidedIntroSeededRef.current) return;
    const guided = guidedEntranceOf(entranceSession);
    if (guided.state !== "READY" || guided.introductionSeeded) return;
    guidedIntroSeededRef.current = true;
    const begun = beginNexoraGuidedEntranceIntroduction(
      entranceSession,
      interaction,
    );
    setEntranceSession(begun.session);
    setConversationalMessages(
      Object.freeze([
        composeNexoraGuidedEntranceIntroMessage({ seed: "nex-ent1-intro" }),
      ]),
    );
  }, [entranceSession, interaction]);
  const [executiveContext, setExecutiveContext] =
    useState<NexoraExecutiveContextSnapshot>(() =>
      createEmptyNexoraExecutiveContextSnapshot({
        currentWorkspaceId: "overview",
        managerWorkspaceId: readLiveExecutiveDataWorkspaceId(),
      }),
    );
  useEffect(() => {
    setExecutiveContext((current) =>
      current.managerWorkspaceId === dataWorkspaceId
        ? current
        : freezeExecutiveContextSnapshot({
            ...current,
            managerWorkspaceId: dataWorkspaceId,
          }),
    );
  }, [dataWorkspaceId]);
  const [scenarioSession, setScenarioSession] =
    useState<NexoraExecutiveScenarioSession>(() =>
      createEmptyNexoraExecutiveScenarioSession(),
    );
  const [decisionSession, setDecisionSession] =
    useState<NexoraExecutiveDecisionSession>(() =>
      createEmptyNexoraExecutiveDecisionSession(),
    );
  /** CC:10R / CC:10R.1 — one canonical Decision Runtime; flow fixtures bootstrap only. */
  const decisionRuntimeRef = useRef<NexoraCanonicalDecisionRuntime | null>(null);
  if (decisionRuntimeRef.current == null) {
    decisionRuntimeRef.current = createNexoraCanonicalDecisionRuntime({
      authorityId: "nexora.executive-shell.decision-runtime",
      initialDecisions: permitProductFixtures
        ? bootstrapCanonicalDecisionsFromFlowFixtures(
            createInitialNexoraMVPFlowDecisionRecords(),
          )
        : [],
    });
  }
  const decisionRuntime = decisionRuntimeRef.current;
  const executionRuntimeRef =
    useRef<NexoraCanonicalExecutionRuntimeAdapter | null>(null);
  if (executionRuntimeRef.current == null) {
    executionRuntimeRef.current = createNexoraCanonicalExecutionRuntime({
      decisionRuntime: decisionRuntime.adapter,
      authorityId: "nexora.executive-shell.execution-runtime",
    });
  }
  const executionRuntime = executionRuntimeRef.current;
  useEffect(() => {
    return subscribeDemoReset((result) => {
      if (result.status !== "reset") return;
      setActiveCsvImport(null);
      setActiveLiveObservation(null);
      setSourceAdvisorContext(null);
      setScenarioSession(createEmptyNexoraExecutiveScenarioSession());
      setDecisionSession(createEmptyNexoraExecutiveDecisionSession());
      setExecutiveContext(
        createEmptyNexoraExecutiveContextSnapshot({
          currentWorkspaceId: "overview",
          managerWorkspaceId: DEMO_WORKSPACE_ID,
        }),
      );
      setConversationalMessages(
        Object.freeze([
          composeNexoraGuidedEntranceIntroMessage({ seed: "nex-ent1-intro" }),
        ]),
      );
      setInteraction(
        createInitialNexoraMVPObjectInteractionState({
          workspace: application.workspace,
          presentationState: application.presentationState,
          environmentIntent: application.environmentIntent,
        }),
      );
      setFlowDomain(
        containNexoraMVPFlowDomainForManagerWorkspace(createEmptyNexoraMVPFlowDomainState(), {
          workspaceId: DEMO_WORKSPACE_ID,
          decisions: decisionRuntime.adapter.listDecisions(),
          executions: executionRuntime.listExecutions(),
        }),
      );
    });
  }, [application.environmentIntent, application.presentationState, application.workspace, decisionRuntime, executionRuntime]);
  useEffect(() => {
    if (deploymentMode === "hosted" && !isCustomerHostedWorkspaceId(dataWorkspaceId)) {
      hostedOperationalApplyRef.current = true;
      decisionRuntime.hydrateDecisions([]);
      executionRuntime.hydrateExecutions([]);
      const emptyScenes = Object.freeze([]);
      savedScenesRef.current = emptyScenes;
      setSavedScenes(emptyScenes);
      setSavedSceneHydration({ status: "empty", rejectedRecords: 0 });
      hostedOperationalApplyRef.current = false;
      return;
    }
    const hosted = deploymentMode === "hosted" && isCustomerHostedWorkspaceId(dataWorkspaceId);
    if (hosted) {
      let cancelled = false;
      hostedOperationalApplyRef.current = true;
      const project = () => {
        setFlowDomain((current) =>
          containNexoraMVPFlowDomainForManagerWorkspace(
            projectNexoraMVPFlowDecisionsFromCanonicalRuntime(
              createEmptyNexoraMVPFlowDomainState(),
              decisionRuntime.adapter,
            ),
            {
              workspaceId: dataWorkspaceId,
              decisions: decisionRuntime.adapter.listDecisions(),
              executions: executionRuntime.listExecutions(),
            },
          ),
        );
        setDecisionRevision((revision) => revision + 1);
      };
      const startedGeneration = accountStorageGeneration;
      const startedUserId = session.userId;
      const stillCurrent = () => hostedResponseStillCurrent({
        startedGeneration,
        currentGeneration: nexoraAccountStorageGeneration(),
        startedWorkspaceId: dataWorkspaceId,
        currentWorkspaceId: dataWorkspaceIdRef.current,
        startedUserId,
        currentUserId: hostedAccountStorageUserId(),
      });
      void loadHostedOperations(dataWorkspaceId).then((snapshot) => {
        if (cancelled || !stillCurrent()) return;
        decisionRuntime.hydrateDecisions(snapshot.decisions);
        executionRuntime.hydrateExecutions(snapshot.executions);
        const scenes = Object.freeze([...snapshot.scenes]);
        savedScenesRef.current = scenes;
        setSavedScenes(scenes);
        setSavedSceneHydration({
          status: snapshot.scenes.length > 0 ? "loaded" : "empty",
          rejectedRecords: 0,
        });
        setHostedOperationalPhase("ready");
        hostedOperationalApplyRef.current = false;
        project();
      }).catch(() => {
        if (cancelled || !stillCurrent()) return;
        setHostedOperationalPhase("error");
        setSavedSceneHydration({ status: "unavailable", rejectedRecords: 0 });
        hostedOperationalApplyRef.current = false;
      });
      return () => {
        cancelled = true;
      };
    }
    const fixtures = bootstrapCanonicalDecisionsFromFlowFixtures(
      createInitialNexoraMVPFlowDecisionRecords(),
    );
    const fallback = permitProductFixtures ? fixtures : [];
    let hydrated = fallback;
    try {
      hydrated = hydrateNexoraCanonicalDecisionRuntimeRecords(
        window.sessionStorage.getItem(
          hostedAccountSessionKey(NEXORA_CANONICAL_DECISION_RUNTIME_SESSION_KEY),
        ),
        fallback,
      );
    } catch {
      // Browser storage may be unavailable; the canonical Runtime remains valid.
    }
    if (!permitProductFixtures) {
      hydrated = hydrated.filter(
        (record) => !isNexoraMVPProductFixtureDecisionId(record.decisionId),
      );
    }
    decisionRuntime.hydrateDecisions(hydrated);

    const syncDecisionProjection = () => {
      setFlowDomain((current) => {
        const projected = projectNexoraMVPFlowDecisionsFromCanonicalRuntime(
          permitProductFixtures ? current : createEmptyNexoraMVPFlowDomainState(),
          decisionRuntime.adapter,
        );
        return permitProductFixtures
          ? projected
          : containNexoraMVPFlowDomainForManagerWorkspace(projected, {
              workspaceId: dataWorkspaceId,
              decisions: decisionRuntime.adapter.listDecisions(),
              executions: executionRuntime.listExecutions(),
            });
      });
      setDecisionRevision((revision) => revision + 1);
      try {
        window.sessionStorage.setItem(
          hostedAccountSessionKey(NEXORA_CANONICAL_DECISION_RUNTIME_SESSION_KEY),
          serializeNexoraCanonicalDecisionRuntimeState(
            decisionRuntime.getState(),
          ),
        );
      } catch {
        // Persistence availability does not change Decision semantics.
      }
    };

    syncDecisionProjection();
    return decisionRuntime.subscribe(syncDecisionProjection);
  }, [accountStorageGeneration, dataWorkspaceId, decisionRuntime, deploymentMode, executionRuntime, permitProductFixtures, session.userId]);
  useEffect(() => {
    if (deploymentMode === "hosted" && !isCustomerHostedWorkspaceId(dataWorkspaceId)) return;
    const hosted = deploymentMode === "hosted" && isCustomerHostedWorkspaceId(dataWorkspaceId);
    if (hosted) {
      const persist = () => {
        if (hostedOperationalApplyRef.current || dataWorkspaceIdRef.current !== dataWorkspaceId) return;
        const decisions = decisionRuntime.adapter.listDecisions().filter(
          (record) => record.workspaceId === dataWorkspaceId,
        );
        const executions = executionRuntime.listExecutions().filter(
          (record) => record.workspaceId === dataWorkspaceId,
        );
        const startedGeneration = nexoraAccountStorageGeneration();
        const startedUserId = hostedAccountStorageUserId();
        void saveHostedOperations(dataWorkspaceId, { decisions, executions }).then(() => {
          if (!hostedResponseStillCurrent({
            startedGeneration,
            currentGeneration: nexoraAccountStorageGeneration(),
            startedWorkspaceId: dataWorkspaceId,
            currentWorkspaceId: dataWorkspaceIdRef.current,
            startedUserId,
            currentUserId: hostedAccountStorageUserId(),
          })) return;
          setHostedOperationalPhase("ready");
        }).catch(() => {
          if (!hostedResponseStillCurrent({
            startedGeneration,
            currentGeneration: nexoraAccountStorageGeneration(),
            startedWorkspaceId: dataWorkspaceId,
            currentWorkspaceId: dataWorkspaceIdRef.current,
            startedUserId,
            currentUserId: hostedAccountStorageUserId(),
          })) return;
          setHostedOperationalPhase("error");
        });
      };
      const unsubscribeDecision = decisionRuntime.subscribe(() => {
        setFlowDomain((current) =>
          containNexoraMVPFlowDomainForManagerWorkspace(
            projectNexoraMVPFlowDecisionsFromCanonicalRuntime(current, decisionRuntime.adapter),
            {
              workspaceId: dataWorkspaceId,
              decisions: decisionRuntime.adapter.listDecisions(),
              executions: executionRuntime.listExecutions(),
            },
          ),
        );
        setDecisionRevision((revision) => revision + 1);
        persist();
      });
      const unsubscribeExecution = executionRuntime.subscribe(() => {
        setFlowDomain((current) =>
          containNexoraMVPFlowDomainForManagerWorkspace(
            projectNexoraMVPFlowExecutionsFromCanonicalRuntime(current, executionRuntime),
            {
              workspaceId: dataWorkspaceId,
              decisions: decisionRuntime.adapter.listDecisions(),
              executions: executionRuntime.listExecutions(),
            },
          ),
        );
        setExecutionRevision((revision) => revision + 1);
        persist();
      });
      return () => {
        unsubscribeDecision();
        unsubscribeExecution();
      };
    }
    let hydrated: readonly NexoraCanonicalExecution[] = Object.freeze([]);
    try {
      hydrated = hydrateNexoraCanonicalExecutionRuntimeRecords(
        window.sessionStorage.getItem(
          hostedAccountSessionKey(NEXORA_CANONICAL_EXECUTION_RUNTIME_SESSION_KEY),
        ),
        [],
      );
    } catch {
      // Browser storage may be unavailable; the canonical Runtime remains valid.
    }
    executionRuntime.hydrateExecutions(hydrated);

    const persistExecutionProjection = () => {
      setFlowDomain((current) => {
        const projected = projectNexoraMVPFlowExecutionsFromCanonicalRuntime(
          current,
          executionRuntime,
        );
        return permitProductFixtures
          ? projected
          : containNexoraMVPFlowDomainForManagerWorkspace(projected, {
              workspaceId: dataWorkspaceId,
              decisions: decisionRuntime.adapter.listDecisions(),
              executions: executionRuntime.listExecutions(),
            });
      });
      setExecutionRevision((revision) => revision + 1);
      try {
        window.sessionStorage.setItem(
          hostedAccountSessionKey(NEXORA_CANONICAL_EXECUTION_RUNTIME_SESSION_KEY),
          serializeNexoraCanonicalExecutionRuntimeState(
            executionRuntime.getState(),
          ),
        );
      } catch {
        // Persistence availability does not change Execution semantics.
      }
    };

    persistExecutionProjection();
    return executionRuntime.subscribe(persistExecutionProjection);
  }, [accountStorageGeneration, dataWorkspaceId, decisionRuntime, deploymentMode, executionRuntime, permitProductFixtures, session.userId]);
  const executiveContextRef = useRef(executiveContext);
  executiveContextRef.current = executiveContext;
  const [conversationalProcessing, setConversationalProcessing] =
    useState(false);
  const conversationalProcessingRef = useRef(false);
  const [conversationalLastTrace, setConversationalLastTrace] =
    useState<NexoraConversationalExperienceTrace | null>(null);
  const [ecaActionPlan, setEcaActionPlan] =
    useState<EcaConversationActionPlan | null>(null);
  const [ecaInitiativeJudgment, setEcaInitiativeJudgment] =
    useState<EcaExecutiveInitiativeJudgment | null>(null);
  const [ecaInformationNeedJudgment, setEcaInformationNeedJudgment] =
    useState<EcaExecutiveInformationNeedJudgment | null>(null);
  const [ecaAnswerIntakeJudgment, setEcaAnswerIntakeJudgment] =
    useState<EcaExecutiveAnswerIntakeJudgment | null>(null);
  const [ecaDialogueStrategy, setEcaDialogueStrategy] =
    useState<EcaExecutiveDialogueStrategy | null>(null);
  const [ecaRecommendationJudgment, setEcaRecommendationJudgment] =
    useState<EcaExecutiveRecommendationJudgment | null>(null);
  const [ecaCommitmentJudgment, setEcaCommitmentJudgment] =
    useState<EcaExecutiveCommitmentJudgment | null>(null);
  const [ecaExecutionReadinessJudgment, setEcaExecutionReadinessJudgment] =
    useState<EcaExecutiveExecutionReadinessJudgment | null>(null);
  const [ecaLiveExecutionJudgment, setEcaLiveExecutionJudgment] =
    useState<EcaLiveExecutionJudgment | null>(null);
  const [ecaOutcomeJudgment, setEcaOutcomeJudgment] =
    useState<EcaExecutiveOutcomeJudgment | null>(null);
  const [ecaLearningClosureJudgment, setEcaLearningClosureJudgment] =
    useState<EcaExecutiveLearningClosureJudgment | null>(null);
  const [dataAdvDiagnostics, setDataAdvDiagnostics] =
    useState<AdvisorDataInquiryDiagnostics | null>(null);
  const ecaWorkingContextRef = useRef<EcaWorkingConversationContext | null>(null);
  const conversationalAdvisorGroundingRef =
    useRef<NexoraConversationalAdvisorGrounding | null>(null);
  const onConversationalAdvisorGroundingChange = useCallback(
    (grounding: NexoraConversationalAdvisorGrounding) => {
      conversationalAdvisorGroundingRef.current = grounding;
    },
    [],
  );
  const lastConversationalCommandIdRef = useRef<string | null>(null);
  const lastManagerUtteranceRef = useRef<string | null>(null);
  const entranceSessionRef = useRef(entranceSession);
  entranceSessionRef.current = entranceSession;
  const stageEducationAckLockRef = useRef(false);
  if (stageEducationOf(entranceSession).state === "INACTIVE") {
    stageEducationAckLockRef.current = false;
  }
  const objectEducationAckLockRef = useRef<string | null>(null);
  if (objectEducationOf(entranceSession).state === "NOT_STARTED") {
    objectEducationAckLockRef.current = null;
  }
  const conversationalMessageSeqRef = useRef(0);
  const [guidedAttention, setGuidedAttention] = useState(emptyNexoraGuidedAttentionRuntime);
  const guidedAttentionRef = useRef(guidedAttention);
  guidedAttentionRef.current = guidedAttention;
  const [visualView, setVisualView] = useState<NexoraVisualViewRuntime>(emptyNexoraVisualViewRuntime);
  const visualViewRef = useRef(visualView);
  visualViewRef.current = visualView;
  const [visualizationRoute, setVisualizationRoute] = useState<
    import("@/app/lib/stage-prod/stageProdExecutiveVisualizationRoute").StageProdExecutiveVisualizationRoute | null
  >(null);
  const [paretoPresentation, setParetoPresentation] = useState<
    import("@/app/lib/director/nexoParetoDirectorPresentation").NexoParetoDirectorPresentation | null
  >(null);
  const [analyticalChartPresentation, setAnalyticalChartPresentation] = useState<
    import("@/app/lib/nexo-family/nexoFamilyChartPresentation").NexoFamilyChartPresentation | null
  >(null);
  useEffect(() => {
    setParetoPresentation((current) => {
      if (!current) return current;
      if (current.workspaceId !== dataWorkspaceId) return null;
      if (current.deckId && current.deckId !== activeDeckId) return null;
      return current;
    });
    setAnalyticalChartPresentation((current) => {
      if (!current) return current;
      if (current.workspaceId !== dataWorkspaceId) return null;
      if (current.deckId && current.deckId !== activeDeckId) return null;
      return current;
    });
  }, [dataWorkspaceId, activeDeckId]);
  const canStepBackRef = useRef(false);
  useEffect(() => {
    const presentation = guidedAttention.presentation;
    if (presentation == null) return;
    const remaining = Math.max(0, presentation.expiresAtMs - Date.now());
    const timer = window.setTimeout(() => {
      setGuidedAttention((current) =>
        applyNexoraGuidedAttentionRuntime({
          previous: current,
          nowMs: Date.now(),
        }),
      );
    }, remaining);
    return () => window.clearTimeout(timer);
    // Expiry is keyed by the current cue identity, not the presentation object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guidedAttention.presentation?.requestId, guidedAttention.presentation?.expiresAtMs]);
  const [investigationLevel, setInvestigationLevel] = useState<
    "glance" | "understand" | "investigate"
  >("glance");
  const [comparisonLevel, setComparisonLevel] = useState<
    "choice" | "compare" | "decide"
  >("choice");
  const [investigationDismissedId, setInvestigationDismissedId] = useState<string | null>(
    null,
  );
  const selectedObject = interaction.focusedSubject ?? interaction.selectedSubject;
  useEffect(() => {
    if (selectedObject == null) return;
    const catalogIds = stageCatalogKey.length === 0 ? [] : stageCatalogKey.split("\0");
    if (!catalogIds.includes(selectedObject.id)) return;
    setPackageTabSession((session) =>
      syncSceneOrgRightSelectedObjectTab(session, {
        package: "investigation",
        canonicalId: selectedObject.id,
        label: selectedObject.label,
        ownerWorkspaceId: dataWorkspaceId,
        ownerDemoProfileId: storedDemoProfile,
        ownerDeckId: activeDeckId,
        catalogBound: true,
      }),
    );
  }, [selectedObject?.id, selectedObject?.label, stageCatalogKey, dataWorkspaceId, storedDemoProfile, activeDeckId]);
  const [comparisonAuthority, setComparisonAuthority] =
    useState<NexoraDecisionTheatreComparisonAuthority | null>(null);
  const [decisionReviewOpen, setDecisionReviewOpen] = useState(false);
  const [proposedCandidateId, setProposedCandidateId] = useState<string | null>(null);
  const [decisionRevision, setDecisionRevision] = useState(0);
  const [executionRevision, setExecutionRevision] = useState(0);
  const [managerObjectSession, setManagerObjectSession] =
    useState<ManagerObjectSession>(() => createEmptyManagerObjectSession());
  const managerObjectSessionRef = useRef(managerObjectSession);
  managerObjectSessionRef.current = managerObjectSession;
  const csvSemanticResolverRef = useRef<((utterance: string) => CsvSemanticClarificationResult) | null>(null);
  const csvSemanticConversationFieldRef = useRef<string | null>(null);
  const advisorDataDialogueRef = useRef(emptyAdvisorDataDialogue);

  const explorerKind = navToExplorer(activeNav);
  const detailWorkspaceOpen = activeNav === "Data";
  const selectedDataObjectSourceId =
    csvDataObjects.find((entry) => entry.id === selectedDataObjectId)?.sourceId ??
    null;
  const detailSourceId =
    dataRailSelectedSourceId ??
    selectedDataObjectSourceId ??
    activeCsvImport?.sourceContextId ??
    activeLiveObservation?.sourceContextId ??
    null;
  analyticalSelectedSourceRef.current = detailSourceId;
  const detailWorkspaceTarget = useMemo(() => {
    if (detailLaunchReference) return detailLaunchReference;
    if (detailSourceId == null) return emptySceneOrgDetailReference();
    return createSceneOrgCanonicalReference({
      canonicalId: detailSourceId,
      kind: "data-source",
      owner: "RDI source authority",
    });
  }, [detailLaunchReference, detailSourceId]);
  const detailConfigurationAvailable = useMemo(
    () =>
      detailSourceId != null &&
      committedCsvImports.some(
        (source) => source.sourceContextId === detailSourceId,
      ),
    [committedCsvImports, detailSourceId],
  );
  const workspaceRegistry = getNexoraMVPWorkspaceRegistry();
  const workspaceLabel =
    workspaceRegistry.find((entry) => entry.kind === application.workspace)
      ?.label ?? application.workspace;

  const stageCatalog = useMemo(
    () =>
      projectNexoraMVPCatalogDecisionStatusesFromFlowDomain(
        dataRealityExperience.catalog,
        flowDomain,
      ),
    [dataRealityExperience.catalog, flowDomain],
  );

  const theatreProjection = useMemo(
    () => {
      void decisionRevision;
      void executionRevision;
      const relatedExecutions = executionRuntime.listExecutions().filter((item) =>
        permitProductFixtures || item.workspaceId === dataWorkspaceId,
      );
      return projectNexoraDecisionTheatreFoundation({
        stageState: interaction,
        catalog: stageCatalog,
        investigationLevel,
        comparisonLevel,
        ncaActiveComparison: managerObjectSession.ncaConversationState?.activeComparison
          ? Object.freeze({
              candidateIds: managerObjectSession.ncaConversationState.activeComparison.candidateIds,
              candidateKind: managerObjectSession.ncaConversationState.activeComparison.candidateKind,
              criterion: managerObjectSession.ncaConversationState.activeComparison.criterion,
            })
          : null,
        comparisonAuthority,
        decisionReviewOpen,
        proposedCandidateId,
        authoritativeDecisions: Object.freeze(
          decisionRuntime.adapter.listDecisions()
            .filter((item) => item.status === "Approved")
            .filter((item) => permitProductFixtures || item.workspaceId === dataWorkspaceId)
            .map((item) =>
              Object.freeze({
                decisionId: item.decisionId,
                title: item.title,
                status: item.status,
                scenarioId: item.scenarioId ?? null,
                committedBy: item.committedBy ?? null,
              }),
            ),
        ),
        pendingDecisionConfirmation: Boolean(decisionSession.pendingConfirmation),
        authoritativeExecutions: Object.freeze(
          relatedExecutions.map((item) =>
            Object.freeze({
              executionId: item.executionId,
              decisionId: item.decisionId,
              title: item.title,
              status: item.status,
              ownerIds: item.ownerIds,
              blockers: item.blockers,
              risks: item.risks,
              milestones: item.milestones,
              progress: item.progress,
            }),
          ),
        ),
        executionRuntimeAvailable: true,
        executionStarted: relatedExecutions.some(
          (item) =>
            item.status === "in-progress" ||
            item.status === "blocked" ||
            item.status === "at-risk" ||
            item.status === "completed",
        ),
        authoritativeOutcomeObservations: mapCapturedObservationsForTheatre({
          captured: listCapturedObservations(),
          executions: relatedExecutions,
        }),
      });
    },
    [
      interaction,
      stageCatalog,
      investigationLevel,
      comparisonLevel,
      managerObjectSession,
      comparisonAuthority,
      decisionReviewOpen,
      proposedCandidateId,
      decisionRuntime,
      decisionSession,
      decisionRevision,
      executionRuntime,
      executionRevision,
      dataWorkspaceId,
      permitProductFixtures,
    ],
  );
  const theatreIconicObjects = theatreProjection.iconicObjects;
  const visualPresentations = useMemo(
    () => presentationByParticipantId(theatreProjection.visualGrammar),
    [theatreProjection],
  );

  const stageInteraction = useMemo(() => {
    const base = deriveNexoraMVPStageInteractionPresentation(
      interaction,
      stageCatalog,
      {
        ...(experienceContext === "GUIDED_ENTRANCE" ||
        stageManagerWorkspaceId === BUSINESS_DEMO_WORKSPACE_ID
          ? { overviewOccupancy: "current-catalog" as const }
          : {}),
        activeManagerWorkspaceId: stageManagerWorkspaceId,
      },
    );
    const withWorkspace = deriveNexoraMVPWorkspacePresentation(
      base,
      interaction.workspace,
    );
    const withDensity = applyNexoraMVPPresentationDensity(
      withWorkspace,
      interaction.presentationState,
    );
    const withChoreography =
      applyDataRealityAwareSceneChoreographyToStagePresentation(
        withDensity,
        dataRealitySceneChoreography.choreography,
      );
    const withConnections =
      applyDataRealityAwareConnectionsContextToStagePresentation(
        withChoreography,
        dataRealityConnectionsContext.connectionsContext,
      );
    const withObjectVisual =
      applyDataRealityObjectVisualStateToStagePresentationWithRetention(
        withConnections,
        dataRealitySceneChoreography.choreography.attentionRetention
          .objectIds,
      );
    const withFocus =
      applyDataRealityFocusSceneChoreographyToStagePresentation(
        withObjectVisual,
        dataRealitySceneChoreography.choreography,
      );
    const withConnectionVisual =
      applyDataRealityConnectionsContextVisualStateToStagePresentation(
        withFocus,
        dataRealityConnectionsContext.connectionsContext,
      );
    const withReadability =
      applyDataRealityExecutiveReadabilityToStagePresentation(
        withConnectionVisual,
      );
    // SP:4.1C grammar → SP:4.3 network (overview) → SP:4.2 plane
    // → STAGE-2D:2 flatten → STAGE-2D:3 click-to-center (focus) → STAGE-2D:1 camera.
    const withGrammar = applyExecutiveFocusVisualGrammarToStagePresentation(
      withReadability,
      { presentationDepth: interaction.presentationState },
    );
    const withNetwork =
      applyExecutiveNetworkTopologyToStagePresentation(withGrammar);
    const withPlane =
      applyExecutivePresentationPlaneToStagePresentation(withNetwork);
    const withTopologyPlane =
      applyExecutiveStage2DTopologyPlaneToStagePresentation(withPlane);
    const withRecomposition =
      applyExecutiveStage2DTopologyRecompositionToStagePresentation(
        withTopologyPlane,
      );
    // UX:5-FIX1 — collection peers are a distinct no-anchor topology mode.
    // Reassert membership and hard XY separation after every upstream writer.
    const withCollectionIntegrity =
      applyNexoraMVPExecutiveCollectionIntegrity(withRecomposition);
    const withLabels =
      applyExecutiveStageObjectLabelTerritoryToStagePresentation(
        withCollectionIntegrity,
        { presentationLevel: interaction.presentationState },
      );
    return applyExecutiveStageFixedCameraToStagePresentation(withLabels);
  }, [
    interaction,
    stageCatalog,
    stageManagerWorkspaceId,
    experienceContext,
    dataRealitySceneChoreography.choreography,
    dataRealityConnectionsContext.connectionsContext,
  ]);
  canStepBackRef.current = stageInteraction.canStepBack === true;

  const nmiLive = useMemo(
    () =>
      hostNmiLiveManagementIntelligence({
        catalog: dataRealityExperience.catalog,
        queueEntries: stageInteraction.queueEntries ?? [],
        focusedSubjectId:
          stageInteraction.focusedSubjectId ?? stageInteraction.selectedSubjectId ?? null,
      }),
    [
      dataRealityExperience.catalog,
      stageInteraction.queueEntries,
      stageInteraction.focusedSubjectId,
      stageInteraction.selectedSubjectId,
    ],
  );
  const nmiLiveRef = useRef(nmiLive);
  nmiLiveRef.current = nmiLive;

  const managementLevels = useMemo(
    () =>
      composeNmiLiveManagementLevels({
        map: nmiLive.map,
        selectedCanonicalId:
          stageInteraction.focusedSubjectId ??
          stageInteraction.selectedSubjectId ??
          null,
      }),
    [
      nmiLive.map,
      stageInteraction.focusedSubjectId,
      stageInteraction.selectedSubjectId,
    ],
  );
  const managementLevelSpatial = managementLevels.spatial;
  const relationshipRevision = useSyncExternalStore(
    subscribeCanonicalRelationships,
    canonicalRelationshipRevision,
    () => 0,
  );
  const relationshipAuthorityStatus = canonicalRelationshipAuthorityStatus();
  const deckRelationshipGraph = useMemo(() => {
    if (!managerDecksEligible || activeDeckId == null) return null;
    return resolveDeckRelationshipGraph({
      workspaceId: dataWorkspaceId,
      deckId: activeDeckId,
      authorizedObjectIds: authorizedCanonicalObjectIds,
    });
  }, [activeDeckId, authorizedCanonicalObjectIds, dataWorkspaceId, managerDecksEligible, relationshipAuthorityStatus, relationshipRevision]);
  const topologyAnalysis = useMemo(() => {
    if (!managerDecksEligible || activeDeckId == null || deckRelationshipGraph == null) return null;
    return analyzeCanonicalTopology({
      workspaceId: dataWorkspaceId,
      deckId: activeDeckId,
      contextKey: topologyContextKey,
      nodeIds: authorizedCanonicalObjectIds,
      relationships: deckRelationshipGraph.relationships,
    });
  }, [activeDeckId, authorizedCanonicalObjectIds, dataWorkspaceId, deckRelationshipGraph, managerDecksEligible, topologyContextKey]);
  useEffect(() => {
    if (topologyAnalysis == null || topologySelection.key !== topologyAnalysis.contextKey || topologySelection.type == null) return;
    const current = topologyAnalysis.candidates.find((candidate) =>
      candidate.topologyType === topologySelection.type &&
      candidate.hierarchy === topologySelection.hierarchy &&
      candidate.structuralStatus === "MATCH");
    if (current) return;
    setTopologySelection((selection) => selection.type == null ? selection : {
      ...selection,
      type: null,
      revalidation: "fallback",
    });
  }, [topologyAnalysis, topologySelection]);
  const deckRelationshipGraphRef = useRef(deckRelationshipGraph);
  deckRelationshipGraphRef.current = deckRelationshipGraph;

  const decisionDomainRevisionValue = useSyncExternalStore(
    subscribeDecisionDomain,
    decisionDomainRevision,
    () => 0,
  );
  const causalInvestigationRevisionValue = useSyncExternalStore(
    subscribeCausalInvestigations,
    causalInvestigationRevision,
    () => 0,
  );
  const [impactRequest, setImpactRequest] = useState<{ decisionId: string; depth: number } | null>(null);
  useEffect(() => {
    setImpactRequest(null);
  }, [activeDeckId, dataWorkspaceId]);
  const impactAnalysis = useMemo(() => {
    if (!managerDecksEligible || activeDeckId == null || impactRequest == null) return null;
    return previewDecisionImpact({
      workspaceId: dataWorkspaceId,
      deckId: activeDeckId,
      decisionId: impactRequest.decisionId,
      maxDepth: impactRequest.depth,
    });
  }, [
    activeDeckId,
    canonicalObjectRevisionValue,
    csvImportStoreVersion,
    dataWorkspaceId,
    decisionDomainRevisionValue,
    impactRequest,
    managerDecksEligible,
    relationshipRevision,
  ]);
  const decisionSolar = useMemo(() => {
    if (!managerDecksEligible || activeDeckId == null) return emptyDecisionSolarLayout();
    return projectDecisionSolar({ workspaceId: dataWorkspaceId, deckId: activeDeckId });
  }, [activeDeckId, dataWorkspaceId, decisionDomainRevisionValue, managerDecksEligible]);
  const decisionStageObjects = useMemo(() => {
    if (stageView !== DECISION_SOLAR_VIEW) return [];
    return decisionSolar.nodes.flatMap((node) => {
      if (node.kind === "ORGANIZATIONAL_OBJECT") return [];
      return [presentDecisionNodeForStage({
        workspaceId: dataWorkspaceId,
        node,
        related: decisionSolar.edges
          .filter((edge) => edge.sourceId === node.id || edge.targetId === node.id)
          .map((edge) => `${edge.relationshipType}:${edge.sourceId === node.id ? edge.targetId : edge.sourceId}`),
      })];
    });
  }, [dataWorkspaceId, decisionSolar, stageView]);
  const impactRoles = useMemo(() => {
    const roles = new Map<string, "SELECTED_DECISION" | "DIRECT_TARGET" | "CONNECTED_OBJECT">();
    if (stageView !== DECISION_SOLAR_VIEW || impactAnalysis?.status !== "ready") return roles;
    roles.set(impactAnalysis.preview.decisionId, "SELECTED_DECISION");
    for (const target of impactAnalysis.preview.directTargets) roles.set(target.objectId, "DIRECT_TARGET");
    for (const connected of impactAnalysis.preview.connectedObjects) roles.set(connected.objectId, "CONNECTED_OBJECT");
    return roles;
  }, [impactAnalysis, stageView]);
  const [showDataSources, setShowDataSources] = useState(true);
  const [stageVisibilityReady, setStageVisibilityReady] = useState(false);
  const [rememberedStagePositions, setRememberedStagePositions] = useState<{
    key: string;
    positions: Readonly<Record<string, { readonly x: number; readonly y: number }>>;
  }>({ key: "", positions: {} });
  useEffect(() => {
    setShowDataSources(readStageDataSourceVisibility(dataWorkspaceId, activeDeckId, managerDecksEligible));
    setStageVisibilityReady(true);
  }, [activeDeckId, dataWorkspaceId, managerDecksEligible]);
  const stageOrderedIds = managerDecksEligible
    ? [
      ...authorizedCanonicalObjectIds,
      ...decisionStageObjects.map((object) => object.id),
      ...stagedDataObjectIds.filter((id) => csvDataObjects.some((object) => object.id === id)),
    ]
    : [...stagedDataObjectIds];
  const stagePositionKey = `${dataWorkspaceId}|${spatialContextDeckId ?? ""}|${spatialContextDemo ?? ""}`;
  const rememberedPositions = rememberedStagePositions.key === stagePositionKey
    ? rememberedStagePositions.positions
    : {};
  const hiddenCsvIdList = showDataSources || !managerDecksEligible
    ? []
    : csvDataObjects.map((object) => object.id);
  const stageVisibleIds = stageOrderedIds.filter((id) => !hiddenCsvIdList.includes(id));
  const stagePositionPlan = stableVisibleStagePositions({
    orderedIds: stageOrderedIds,
    visibleIds: stageVisibleIds,
    saved: sceneSpatialPositions,
    remembered: rememberedPositions,
  });
  const executivePresentationPositions = useMemo(() => {
    if (!managerDecksEligible || stageView !== STAGE_PRESENTATION_VIEW) {
      return stagePositionPlan.positions;
    }
    const durable = Object.keys(sceneSpatialPositions).length > 0
      || (sceneSpatialSession.workspaceId === dataWorkspaceId
        && sceneSpatialSession.deckId === spatialContextDeckId
        && sceneSpatialSession.manualIds.length > 0);
    return applyExecutiveStagePresentationLayout({
      objectIds: stageVisibleIds,
      layout: stageLayout,
      selectedObjectId: selectedDataObjectId,
      relationships: deckRelationshipGraph?.relationships ?? [],
      current: stagePositionPlan.positions,
      durable,
    });
  }, [
    dataWorkspaceId,
    deckRelationshipGraph,
    managerDecksEligible,
    sceneSpatialPositions,
    sceneSpatialSession.deckId,
    sceneSpatialSession.manualIds.length,
    sceneSpatialSession.workspaceId,
    selectedDataObjectId,
    spatialContextDeckId,
    stageLayout,
    stagePositionPlan.positions,
    stageView,
    stageVisibleIds,
  ]);
  const rememberedSignature = JSON.stringify(stagePositionPlan.remembered);
  useEffect(() => {
    if (!stageVisibilityReady) return;
    if (showDataSources !== readStageDataSourceVisibility(dataWorkspaceId, activeDeckId, managerDecksEligible)) return;
    setRememberedStagePositions((current) => {
      if (current.key === stagePositionKey && JSON.stringify(current.positions) === rememberedSignature) return current;
      return { key: stagePositionKey, positions: JSON.parse(rememberedSignature) as typeof current.positions };
    });
  }, [activeDeckId, dataWorkspaceId, managerDecksEligible, rememberedSignature, showDataSources, stagePositionKey, stageVisibilityReady]);
  const dataObjectStage = useMemo(
    () => projectNexoraDecisionTheatreDataObjectsToStage({
      dataObjects: (managerDecksEligible ? [...csvDataObjects, ...organizationalStageObjects, ...decisionStageObjects] : csvDataObjects).map((object) => {
        const impactRole = impactRoles.get(object.id);
        return impactRole ? { ...object, impactRole } : object;
      }),
      visibleDataObjectIds: managerDecksEligible
        ? [
            ...authorizedCanonicalObjectIds,
            ...decisionStageObjects.map((object) => object.id),
            ...stagedDataObjectIds.filter((id) => csvDataObjects.some((object) => object.id === id)),
          ]
        : stagedDataObjectIds,
      selectedDataObjectId,
      businessFocusId: interaction.focusedSubject?.id ?? null,
      stageObjects: stageInteraction.scene.objects,
      sceneIntentKind: theatreProjection.sceneIntent.intentKind,
      ...(managerDecksEligible ? { labelSide: "top-right" as const } : {}),
      spatialPositions: executivePresentationPositions,
      graphEdges: deckRelationshipGraph?.relationships ?? [],
    }),
    [
      authorizedCanonicalObjectIds,
      csvDataObjects,
      impactRoles,
      decisionStageObjects,
      deckRelationshipGraph,
      interaction.focusedSubject?.id,
      organizationalStageObjects,
      managerDecksEligible,
      sceneSpatialPositions,
      executivePresentationPositions,
      stageVisibleIds,
      selectedDataObjectId,
      stagedDataObjectIds,
      stageInteraction.scene.objects,
      theatreProjection.sceneIntent.intentKind,
    ],
  );
  useEffect(() => {
    if (showDataSources || selectedDataObjectId == null) return;
    const selected = dataObjectStage.participants.find((participant) => participant.dataObject.id === selectedDataObjectId);
    if (selected?.dataObject.sourceType === "csv") setSelectedDataObjectId(null);
  }, [dataObjectStage.participants, selectedDataObjectId, showDataSources]);
  const hiddenDataSourceIds = useMemo(
    () => showDataSources || !managerDecksEligible
      ? []
      : dataObjectStage.participants
        .filter((participant) => participant.dataObject.sourceType === "csv")
        .map((participant) => participant.dataObject.id),
    [dataObjectStage.participants, managerDecksEligible, showDataSources],
  );
  const presentedDataObjectStage = useMemo(() => {
    if (hiddenDataSourceIds.length === 0) return dataObjectStage;
    const hidden = new Set(hiddenDataSourceIds);
    return {
      ...dataObjectStage,
      participants: dataObjectStage.participants.filter((participant) => !hidden.has(participant.dataObject.id)),
    };
  }, [dataObjectStage, hiddenDataSourceIds]);
  const solarLayout = useMemo(() => {
    if (stageView !== ORGANIZATIONAL_SOLAR_VIEW) return null;
    return projectOrganizationalSolarLayout({
      objectIds: presentedDataObjectStage.participants.map((participant) => participant.dataObject.id),
      relationships: (deckRelationshipGraph?.relationships ?? []).map((relationship) => ({
        relationshipId: relationship.relationshipId,
        sourceObjectId: relationship.sourceObjectId,
        targetObjectId: relationship.targetObjectId,
        relationshipType: relationship.relationshipType,
        direction: relationship.direction,
      })),
    });
  }, [deckRelationshipGraph, presentedDataObjectStage, stageView]);
  const environmentDataObjectStage = useMemo(() => {
    const placements = stageView === ORGANIZATIONAL_SOLAR_VIEW
      ? (solarLayout?.placements ?? []).map((placement) => [placement.canonicalObjectId, placement.position] as const)
      : stageView === DECISION_SOLAR_VIEW
        ? decisionSolar.placements.map((placement) => [placement.id, placement.position] as const)
        : [];
    if (placements.length === 0) return presentedDataObjectStage;
    const byId = new Map(placements);
    return {
      ...presentedDataObjectStage,
      participants: presentedDataObjectStage.participants.map((participant) => {
        const position = byId.get(participant.dataObject.id);
        if (!position) return participant;
        const plane = Object.freeze([position.x, position.y, 0] as const);
        return {
          ...participant,
          presentation: {
            ...participant.presentation,
            overviewPosition: plane,
            targetPosition: plane,
          },
        };
      }),
    };
  }, [decisionSolar.placements, presentedDataObjectStage, solarLayout, stageView]);
  const visibleExecutiveStage = useMemo(() => {
    const relationships = deckRelationshipGraph?.relationships ?? [];
    let participants = environmentDataObjectStage.participants;
    if (stageFocusActive && selectedDataObjectId) {
      const focused = new Set(executiveStageFocusIds({
        selectedObjectId: selectedDataObjectId,
        objectIds: participants.map((participant) => participant.dataObject.id),
        relationships,
      }));
      participants = participants.map((participant) => (
        focused.has(participant.dataObject.id)
          ? participant
          : {
            ...participant,
            presentation: {
              ...participant.presentation,
              opacity: 0.28,
            },
          }
      ));
    }
    if (stageSearchQuery.trim() || stageObjectFilter !== "all") {
      participants = participants.filter((participant) => {
        const kpi = participant.dataObject.organizational
          ? resolveExecutiveStageObjectKpi({
            workspaceId: participant.dataObject.workspaceId,
            canonicalObjectId: participant.dataObject.id,
          })
          : null;
        if (!executiveStageObjectMatchesQuery({
          label: participant.dataObject.label,
          query: stageSearchQuery,
          category: participant.dataObject.organizational?.objectType ?? participant.dataObject.sourceType,
          kpiName: kpi?.name,
        })) return false;
        if (stageObjectFilter === "missing-evidence") return kpi?.status === "missing-evidence" || kpi?.status === "none";
        if (stageObjectFilter === "attention") return participant.dataObject.unresolvedFieldCount > 0;
        return true;
      });
    }
    if (participants === environmentDataObjectStage.participants) return environmentDataObjectStage;
    return { ...environmentDataObjectStage, participants };
  }, [
    deckRelationshipGraph,
    environmentDataObjectStage,
    selectedDataObjectId,
    stageFocusActive,
    stageObjectFilter,
    stageSearchQuery,
  ]);
  const relationshipInspection = useMemo(() => {
    if (!managerDecksEligible || selectedDataObjectId == null || deckRelationshipGraph == null) return null;
    const authorizedIds = [...authorizedCanonicalObjectIds];
    if (!authorizedIds.includes(selectedDataObjectId)) return null;
    const labels = new Map([
      ...csvDataObjects.map((object) => [object.id, object.label] as const),
      ...organizationalStageObjects.map((object) => [object.id, object.label] as const),
    ]);
    const authorized = new Set(authorizedIds);
    const membership = describeTopologyMembership({
      analysis: topologyAnalysis,
      objectId: selectedDataObjectId,
      selectedType: selectedTopology,
      hierarchy: selectedTopologyHierarchy,
    });
    return {
      authorityStatus: deckRelationshipGraph.authorityStatus,
      topologyMembership: membership,
      candidates: authorizedIds.map((objectId) => ({ objectId, label: labels.get(objectId) ?? objectId })),
      relationships: listCanonicalRelationships(dataWorkspaceId).filter((relationship) =>
        (relationship.sourceObjectId === selectedDataObjectId || relationship.targetObjectId === selectedDataObjectId) &&
        authorized.has(relationship.sourceObjectId) &&
        authorized.has(relationship.targetObjectId)
      ),
      onCreate: (targetObjectId: string, relationshipType: CanonicalRelationshipType) => {
        void coordinateWorkspaceMutation({ workspaceId: dataWorkspaceId }, () => {
          declareCanonicalRelationship({
            workspaceId: dataWorkspaceId,
            sourceObjectId: selectedDataObjectId,
            targetObjectId,
            relationshipType,
            knownObjectIds: authorizedIds,
          });
        });
      },
      onEditType: (relationshipId: string, relationshipType: CanonicalRelationshipType) => {
        void coordinateWorkspaceMutation({ workspaceId: dataWorkspaceId }, () => {
          editCanonicalRelationshipType({ workspaceId: dataWorkspaceId, relationshipId, relationshipType });
        });
      },
      onArchive: (relationshipId: string) => {
        void coordinateWorkspaceMutation({ workspaceId: dataWorkspaceId }, () => {
          archiveCanonicalRelationship(dataWorkspaceId, relationshipId);
        });
      },
      onRestore: (relationshipId: string) => {
        void coordinateWorkspaceMutation({ workspaceId: dataWorkspaceId }, () => {
          restoreCanonicalRelationship(dataWorkspaceId, relationshipId);
        });
      },
      onDelete: (relationshipId: string) => {
        void coordinateWorkspaceMutation({ workspaceId: dataWorkspaceId }, () => {
          deleteCanonicalRelationship(dataWorkspaceId, relationshipId);
        });
      },
    };
  }, [
    authorizedCanonicalObjectIds,
    csvDataObjects,
    dataWorkspaceId,
    deckRelationshipGraph,
    organizationalStageObjects,
    managerDecksEligible,
    relationshipAuthorityStatus,
    relationshipRevision,
    selectedDataObjectId,
    selectedTopology,
    selectedTopologyHierarchy,
    topologyAnalysis,
  ]);

  // NPA-T: establish change baseline only after hydration. Derive must not write
  // or consult the process-global store during SSR (Queue <li> mismatch).
  useEffect(() => {
    const snapshot = buildNexoraMVPExecutiveChangeSnapshot(
      dataRealityExperience.catalog,
      { workspace: interaction.workspace },
    );
    ensureExecutiveChangeBaseline({ currentSnapshot: snapshot });
  }, [dataRealityExperience.catalog, interaction.workspace]);

  const environmentVisual = useMemo(
    () =>
      deriveNexoraMVPSceneEnvironmentVisualState(
        interaction.environmentIntent,
        { uiTheme: resolvedUiTheme },
      ),
    [interaction.environmentIntent, resolvedUiTheme],
  );

  const focusedSubject =
    interaction.focusedSubject ?? interaction.selectedSubject;
  const educationalCenterSubject = useMemo(() => {
    if (experienceContext !== "GUIDED_ENTRANCE") return null;
    const id = entranceSession.centerSubjectId;
    const object =
      dataRealityExperience.catalog.objects.find((entry) => entry.id === id) ??
      dataRealityExperience.catalog.objects[0];
    if (object == null) return null;
    return Object.freeze({
      id: object.id,
      kind: "object" as const,
      label: object.label,
    });
  }, [
    dataRealityExperience.catalog.objects,
    entranceSession.centerSubjectId,
    experienceContext,
  ]);
  const advisorFocusedSubject = resolveExperienceAwareAdvisorSubject({
    experience: experienceContext,
    focused: interaction.focusedSubject,
    selected: interaction.selectedSubject,
    educationalCenter: educationalCenterSubject,
  });

  const executiveActionContext = useMemo((): ExecutiveActionResolutionContext => {
    const sourceObjectId = focusedSubject?.id ?? null;
    const sourceObject = sourceObjectId == null
      ? null
      : dataRealityExperience.catalog.objects.find((entry) => entry.id === sourceObjectId) ?? null;
    return Object.freeze({
      workspaceId: dataWorkspaceId,
      deckId: activeDeckId,
      demoProfileId: isDemoProfileId(storedDemoProfile) ? storedDemoProfile : null,
      sourceObjectId,
      sourceInActiveCatalog: sourceObjectId != null && (
        sourceObject != null ||
        dataRealityExperience.catalog.contextSubjects.some((entry) => entry.id === sourceObjectId)
      ),
      sourceWorkspaceId: sourceObject?.managerWorkspaceId ?? null,
      recordGeneration: causalInvestigationRevisionValue + decisionDomainRevisionValue,
    });
  }, [
    activeDeckId,
    causalInvestigationRevisionValue,
    dataRealityExperience.catalog,
    dataWorkspaceId,
    decisionDomainRevisionValue,
    focusedSubject?.id,
    storedDemoProfile,
  ]);

  const presentationViewModel = useMemo(() => {
    const base = deriveNexoraMVPPresentationViewModel({
      presentationState: interaction.presentationState,
      workspace: interaction.workspace,
      environmentIntent: interaction.environmentIntent,
      subjectId: focusedSubject?.id ?? null,
      subjectKind: focusedSubject?.kind ?? null,
      subjectLabel: focusedSubject?.label ?? null,
    });
    const availableActions = routeExecutivePresentationActions(
      resolveNexoraMVPFlowPresentationActions(
        base.availableActions,
        flowDomain,
        focusedSubject?.id ?? null,
      ),
      executiveActionContext,
    );
    const resolved = Object.freeze({
      ...base,
      essentialStatus: overlayNexoraMVPPresentationStatus(
        base.essentialStatus,
        flowDomain,
        focusedSubject?.id ?? null,
      ),
      availableActions,
    });
    const activeBinding =
      dataRealityExperience.usesActiveDataSource && focusedSubject != null
        ? getDataRealityAwareStageObjectBindingFromExperience(
            dataRealityExperience,
            focusedSubject.id,
          )
        : undefined;
    return alignPresentationViewModelToStageKpiTruth(
      resolved,
      activeBinding,
    );
  }, [dataRealityExperience, executiveActionContext, focusedSubject, flowDomain, interaction]);

  const advisorManagementScope = [
    dataWorkspaceId,
    dataWorkspaceId === DEMO_WORKSPACE_ID && isDemoProfileId(storedDemoProfile)
      ? storedDemoProfile
      : "",
    activeDeckId ?? "",
    String(csvImportStoreVersion),
  ].join("|");
  advisorManagementScopeRef.current = advisorManagementScope;
  const conversationalMessages = useMemo(
    () => advisorMessagesForScope(advisorMessageLog, advisorManagementScope),
    [advisorMessageLog, advisorManagementScope],
  );

  const advisorBridge = useMemo(
    () =>
      buildNexoraMVPAdvisorContextBridge(interaction, stageInteraction),
    [interaction, stageInteraction],
  );

  const liveStageFoundation = useMemo(
    () =>
      projectStageProdLiveFoundation({
        theatre: theatreProjection,
        nmi: nmiLive,
        focusedCanonicalObjectId:
          interaction.focusedSubject?.id ??
          interaction.selectedSubject?.id ??
          null,
        conversationalReferentId:
          advisorBridge.advisorSubjectId ??
          advisorBridge.focusedSubject?.id ??
          null,
      }),
    [advisorBridge, interaction, nmiLive, theatreProjection],
  );

  const timelineBridge = useMemo(
    () => buildNexoraMVPTimelineContextBridge(interaction),
    [interaction],
  );

  const flowContext = useMemo(
    () =>
      deriveNexoraMVPExecutiveFlowContext({
        workspace: interaction.workspace,
        presentationState: interaction.presentationState,
        focusedSubject: interaction.focusedSubject,
        selectedSubject: interaction.selectedSubject,
        catalog: stageCatalog,
      }),
    [interaction, stageCatalog],
  );
  const workflowPresentation = useMemo(() => {
    const focusedId = interaction.focusedSubject?.id ?? null;
    const binding = dataRealityAdvisorExperience.advisorBinding;
    const evidenceSubject =
      focusedId == null
        ? undefined
        : binding.prioritizedSubjects.find(
            (subject) => subject.objectId === focusedId,
          );
    const briefCompleteness =
      stageInteraction.decisionBrief?.completeness ?? "unavailable";
    const evidenceReadiness =
      evidenceSubject != null
        ? evidenceSubject.isUnresolved ||
          !evidenceSubject.hasData ||
          evidenceSubject.evidenceIds.length === 0
          ? ("limited" as const)
          : ("supported" as const)
        : briefCompleteness === "sufficient"
          ? ("supported" as const)
          : briefCompleteness === "partial"
            ? ("limited" as const)
            : ("unknown" as const);
    return deriveNexoraMVPExecutiveWorkflowPresentation({
      context: flowContext,
      flowState: flowDomain,
      evidenceReadiness,
      attentionSubjectId:
        binding.recommendations.recommendedFocus?.subjectId ?? null,
      // EI:6 / APP-4 are not wired to a validated live outcome in /executive.
      outcomeAvailable: false,
      learningAvailable: false,
    });
  }, [
    dataRealityAdvisorExperience.advisorBinding,
    flowContext,
    flowDomain,
    interaction.focusedSubject?.id,
    stageInteraction.decisionBrief?.completeness,
  ]);

  const canonicalHistorySubjectId =
    flowContext.sourceObject?.id ??
    (interaction.focusedSubject?.id?.startsWith("obj-")
      ? interaction.focusedSubject.id
      : interaction.selectedSubject?.id?.startsWith("obj-")
        ? interaction.selectedSubject.id
        : null);
  const managerHistory = useMemo(() => {
    void decisionRevision;
    void executionRevision;
    void csvImportStoreVersion;
    void liveDataStoreVersion;
    const snapshot =
      dataRealityExperience.runtimeState.sourceReality.certifiedAdvisorResult.dataRealitySnapshot;
    const observations = collectLiveHistoricalObservations({
      snapshotKpis: snapshot.kpis,
      datasetId: snapshot.datasetId,
      managerWorkspaceId: dataWorkspaceId,
    });
    if (canonicalHistorySubjectId == null) {
      return readCanonicalHistoricalPresentation({
        subjectId: "",
        decisions: [],
        executions: [],
        observations: [],
        outcomeCaptures: [],
        learnings: [],
      });
    }
    const range = historicalLensRange(timelineLens, new Date().toISOString()) ?? undefined;
    const decisions = decisionRuntime.adapter.listDecisions();
    const executions = executionRuntime.listExecutions();
    return readCanonicalHistoricalPresentation({
      subjectId: canonicalHistorySubjectId,
      subjectLabel: flowContext.sourceObject?.label ?? interaction.focusedSubject?.label ?? null,
      decisions: selectTimelineRecordsForManagerWorkspace(decisions, dataWorkspaceId),
      executions: selectTimelineRecordsForManagerWorkspace(executions, dataWorkspaceId),
      observations,
      outcomeCaptures: selectTimelineCapturesForManagerWorkspace(
        listCapturedObservations(),
        decisions,
        executions,
        dataWorkspaceId,
      ),
      learnings: selectTimelineRecordsForManagerWorkspace(
        listSupportedGroundedLearningForSubject({
          workspaceId: dataWorkspaceId,
          subjectId: canonicalHistorySubjectId,
        }),
        dataWorkspaceId,
      ),
      range,
    });
  }, [
    canonicalHistorySubjectId,
    csvImportStoreVersion,
    dataRealityExperience.runtimeState,
    decisionRevision,
    decisionRuntime,
    executionRevision,
    executionRuntime,
    flowContext.sourceObject?.label,
    interaction.focusedSubject?.label,
    liveDataStoreVersion,
    timelineLens,
    dataWorkspaceId,
  ]);
  const timelinePacks = managerHistory.timeline.map((item) =>
    Object.freeze({
      id: item.projectionKey,
      title: item.title,
      risk: historicalPresentationRisk(item.tone),
      timeLabel: item.timeLabel,
      placeable: item.placeable,
      sourceId: item.sourceId,
      factType: item.factType,
      projectionKey: item.projectionKey,
      group: item.group,
    }),
  );
  const activityEntries = managerHistory.activity.map((item) => historicalActivityEntry(item));

  const dataStatus = useMemo(
    () =>
      projectNexoraExecutiveDataStatus({
        usesActiveDataSource: dataRealityExperience.usesActiveDataSource,
        datasetSource: activeSourceDataset?.source ?? null,
        liveObservationActive: activeLiveObservation != null,
        csvImportActive: activeCsvImport != null,
        hasUnresolvedReality:
          dataRealityExperience.runtimeState.attention.hasUnresolvedReality,
      }),
    [
      activeCsvImport,
      activeLiveObservation,
      activeSourceDataset?.source,
      dataRealityExperience.runtimeState.attention.hasUnresolvedReality,
      dataRealityExperience.usesActiveDataSource,
    ],
  );

  const storageStatus = useMemo(
    () =>
      projectNexoraExecutiveStorageStatus({
        hostedWorkspace: deploymentMode === "hosted" && (
          hostedWorkspaceStatus === "unavailable"
          || session.authenticated
          || isCustomerHostedWorkspaceId(dataWorkspaceId)
        ),
        hydrating: deploymentMode === "hosted" && !workspaceAuthorityReady && hostedWorkspaceStatus !== "unavailable",
        sessionExpired: hostedSessionWatch.state === "expired",
        connectionUnavailable:
          hostedWorkspaceStatus === "unavailable"
          || hostedDeckStatus === "unavailable"
          || hostedSessionWatch.state === "unavailable",
        datasetStatus: dataStatus,
      }),
    [dataStatus, dataWorkspaceId, deploymentMode, hostedDeckStatus, hostedSessionWatch.state, hostedWorkspaceStatus, session.authenticated, workspaceAuthorityReady],
  );

  const context = useMemo(
    () => ({
      company: DEFAULT_CONTEXT.company,
      model: DEFAULT_CONTEXT.model,
      pack: workspaceLabel,
      lens: timelineLens,
      theme,
      liveStatus: storageStatus.label,
      liveStatusKind: storageStatus.kind,
      liveStatusTitle: storageStatus.title,
    }),
    [storageStatus, theme, timelineLens, workspaceLabel],
  );

  const syncExecutiveContextFromRuntime = useCallback(
    (
      nextState: typeof interaction,
      syncSource: "runtime" | "navigation" | "workspace-transition",
    ) => {
      const subjects = projectManagerObjectConversationalSubjects(
        dataRealityExperience.catalog,
      );
      const updated = syncNexoraExecutiveContextFromRuntimeState({
        previousContext: executiveContextRef.current,
        nextState,
        syncSource,
        executiveSubjects: subjects,
        catalog: dataRealityExperience.catalog,
      });
      setExecutiveContext(updated.nextContext);
    },
    [dataRealityExperience.catalog],
  );

  const onWorkspaceChange = useCallback(
    (workspace: NexoraMVPWorkspaceKind) => {
      setInteraction((current) => {
        const next = applyNexoraMVPWorkspaceChangeToInteraction(
          current,
          workspace,
        );
        const subjects = mapNexoraMVPInteractionStateToApplicationSubjects(next);
        setApplication((previous) =>
          Object.freeze({
            ...previous,
            workspace: next.workspace,
            presentationState: next.presentationState,
            environmentIntent: next.environmentIntent,
            selectedSubject: subjects.selectedSubject,
            focusedSubject: subjects.focusedSubject,
            activeSurface: "stage" as const,
          }),
        );
        syncExecutiveContextFromRuntime(next, "workspace-transition");
        return next;
      });
    },
    [syncExecutiveContextFromRuntime],
  );

  const onOverview = useCallback(() => {
    const session = entranceSessionRef.current;
    const experience = resolveExecutiveExperienceContext(session);
    setInteraction((previous) => {
      const reset = resetNexoraExperienceAwareStageOverview({
        state: previous,
        session,
      });
      const next = completeNexoraMVPOperationPresentation(reset, true);
      setApplication((app) => applyInteractionToApplication(app, next));
      // Overview is presentation reset — preserve executive structure (CC:7).
      syncExecutiveContextFromRuntime(next, "runtime");
      setInvestigationDismissedId(
        experience === "GUIDED_ENTRANCE"
          ? (previous.focusedSubject?.id ??
              previous.selectedSubject?.id ??
              session.centerSubjectId)
          : null,
      );
      setInvestigationLevel("glance");
      return next;
    });
  }, [syncExecutiveContextFromRuntime]);

  const onStepBack = useCallback(() => {
    setInteraction((previous) => {
      const next = stepBackNexoraMVPObjectInteraction(previous);
      setApplication((app) => applyInteractionToApplication(app, next));
      syncExecutiveContextFromRuntime(next, "navigation");
      return next;
    });
  }, [syncExecutiveContextFromRuntime]);

  const onStepForward = useCallback(() => {
    setInteraction((previous) => {
      const next = stepForwardNexoraMVPObjectInteraction(previous);
      setApplication((app) => applyInteractionToApplication(app, next));
      syncExecutiveContextFromRuntime(next, "navigation");
      return next;
    });
  }, [syncExecutiveContextFromRuntime]);

  const onNavigateTrailIndex = useCallback(
    (index: number) => {
      setInteraction((previous) => {
        const next = jumpNexoraMVPObjectInteractionNavigationTrail(
          previous,
          index,
        );
        setApplication((app) => applyInteractionToApplication(app, next));
        syncExecutiveContextFromRuntime(next, "navigation");
        return next;
      });
    },
    [syncExecutiveContextFromRuntime],
  );

  const onSelectSubject = useCallback(
    (subjectId: string | null) => {
      latestAskedSubjectRef.current = null;
      setSelectedDataObjectId(null);
      setInteraction((previous) => {
        const selected = selectNexoraMVPInteractionSubject(
          previous,
          subjectId,
          dataRealityExperience.catalog,
        );
        const next = completeNexoraMVPOperationPresentation(
          selected,
          selected !== previous,
        );
        setApplication((app) => applyInteractionToApplication(app, next));
        syncExecutiveContextFromRuntime(next, "runtime");
        setManagerObjectSession((session) =>
          activateManagerObjectFromClick(session, next.focusedSubject?.id ?? subjectId),
        );
        setInvestigationDismissedId(null);
        setInvestigationLevel("glance");
        const nextFocal = next.focusedSubject?.id ?? subjectId;
        const currentView = visualViewRef.current.view;
        if (
          currentView != null &&
          !stageProdRequestedVisualRemainsValid({
            view: currentView,
            focalSubjectId: nextFocal,
          })
        ) {
          setVisualView(emptyNexoraVisualViewRuntime());
          setVisualizationRoute(null);
        }
        const ack = acknowledgeNexoraStageEducationInteraction({
          session: entranceSessionRef.current,
          runtimeState: next,
          subjectId,
        });
        if (ack && !stageEducationAckLockRef.current) {
          stageEducationAckLockRef.current = true;
          setEntranceSession(ack.session);
          conversationalMessageSeqRef.current += 1;
          setConversationalMessages((messages) =>
            Object.freeze([
              ...messages,
              Object.freeze({
                id: `nex-ent2-${conversationalMessageSeqRef.current}-nexora`,
                role: "nexora" as const,
                text: ack.response,
                status: "applied" as const,
                suggestedActions: ack.suggestedActions,
              }),
            ]).slice(-20),
          );
        }
        const objectAck = acknowledgeNexoraObjectEducationInteraction({
          session: entranceSessionRef.current,
          runtimeState: next,
          subjectId,
        });
        if (
          objectAck &&
          objectEducationAckLockRef.current !== subjectId
        ) {
          objectEducationAckLockRef.current = subjectId;
          setEntranceSession(objectAck.session);
          conversationalMessageSeqRef.current += 1;
          setConversationalMessages((messages) =>
            Object.freeze([
              ...messages,
              Object.freeze({
                id: `nex-ent3-${conversationalMessageSeqRef.current}-nexora`,
                role: "nexora" as const,
                text: objectAck.response,
                status: "applied" as const,
                suggestedActions: objectAck.suggestedActions,
              }),
            ]).slice(-20),
          );
        }
        return next;
      });
    },
    [dataRealityExperience.catalog, syncExecutiveContextFromRuntime],
  );

  /**
   * CC:4 debug event — not the production experience path.
   * Production CC:5 uses executeNexoraConversationalExperience → applyNexoraMVPConversationalCommand.
   */
  const lastDebugCc4CommandIdRef = useRef<string | null>(null);
  const onDispatchConversationalCommand = useCallback(
    (command: NexoraConversationalCommand | null) => {
      setInteraction((previous) => {
        const applied = applyNexoraMVPConversationalCommand({
          command,
          state: previous,
          lastAppliedCommandId: lastDebugCc4CommandIdRef.current,
        });
        if (applied.result.status !== "applied") {
          return previous;
        }
        lastDebugCc4CommandIdRef.current = command?.commandId ?? null;
        setApplication((app) =>
          applyInteractionToApplication(app, applied.nextState),
        );
        return applied.nextState;
      });
    },
    [],
  );

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ command?: NexoraConversationalCommand | null }>)
        .detail;
      onDispatchConversationalCommand(detail?.command ?? null);
    };
    window.addEventListener("nexora-cc4-dispatch", handler);
    return () => window.removeEventListener("nexora-cc4-dispatch", handler);
  }, [onDispatchConversationalCommand]);

  /** CC:5 — canonical experience submission (CC:1→2→3→4). */
  const interactionRef = useRef(interaction);
  interactionRef.current = interaction;

  const sceneDeckContextRef = useRef({
    managerDecksEligible: false,
    activeDeckId: null as string | null,
    deckActive: false,
    selectedDataObjectId: null as string | null,
    loading: false,
    authorizedObjectIds: [] as readonly string[],
    visibleSpatial: [] as readonly { canonicalObjectId: string; x: number; y: number }[],
    stageView: STAGE_PRESENTATION_VIEW as StagePresentationView,
    topologyPresentation: null as CanonicalTopologyType | null,
    topologyHierarchy: false,
  });
  sceneDeckContextRef.current = {
    managerDecksEligible,
    activeDeckId,
    deckActive: !managerDecksEligible || deckRegistry.workspaces[dataWorkspaceId]?.decks.find(
      (entry) => entry.deckId === activeDeckId,
    )?.status === "ACTIVE",
    selectedDataObjectId,
    loading: managerDecksEligible && (!csvHydrated || deckStageProjection.status === "loading"),
    authorizedObjectIds: managerDecksEligible
      ? authorizedCanonicalObjectIds
      : dataRealityExperience.catalog.objects.map((object) => object.id),
    visibleSpatial: dataObjectStage.participants.map((participant) => ({
      canonicalObjectId: participant.dataObject.id,
      x: participant.presentation.targetPosition[0],
      y: participant.presentation.targetPosition[1],
    })),
    stageView,
    topologyPresentation: selectedTopology,
    topologyHierarchy: selectedTopologyHierarchy,
  };
  const stageDataObjectsRef = useRef<readonly StageInventoryMember[]>([]);
  stageDataObjectsRef.current = dataObjectStage.participants.map((participant) =>
    classifyDeckStageParticipant(participant.dataObject));
  const placeStageObject = useCallback((id: string, x: number, y: number) => {
    const position = parseStagePlanePosition({ x, y, z: 0 });
    const context = sceneDeckContextRef.current;
    if (
      !position ||
      !context.visibleSpatial.some((entry) => entry.canonicalObjectId === id)
    ) {
      return false;
    }
    const workspaceId = dataWorkspaceIdRef.current;
    const deckId = context.managerDecksEligible ? context.activeDeckId : null;
    const demoProfileId =
      context.managerDecksEligible || workspaceId !== DEMO_WORKSPACE_ID
        ? null
        : storedDemoProfile === "manufacturing" || storedDemoProfile === "project"
          ? storedDemoProfile
          : null;
    setSceneSpatialSession((current) => {
      const same =
        current.workspaceId === workspaceId &&
        current.deckId === deckId &&
        current.demoProfileId === demoProfileId;
      const seeded = same && Object.keys(current.positions).length > 0
        ? current.positions
        : Object.fromEntries(context.visibleSpatial.map((entry) => [entry.canonicalObjectId, { x: entry.x, y: entry.y }]));
      const positions = { ...seeded, [id]: { x: position.x, y: position.y } };
      const manualIds = same ? current.manualIds : [];
      return {
        workspaceId,
        deckId,
        demoProfileId,
        positions,
        manualIds: manualIds.includes(id) ? manualIds : [...manualIds, id],
      };
    });
    return true;
  }, [storedDemoProfile]);
  const setStagePresentationView = useCallback((
    nextView: StagePresentationView,
  ) => {
    const context = sceneDeckContextRef.current;
    setTopologySelection({
      key: `${dataWorkspaceIdRef.current}:${context.managerDecksEligible ? context.activeDeckId ?? "" : ""}`,
      type: null,
      hierarchy: false,
      revalidation: "none",
    });
    setStageViewSession({
      workspaceId: dataWorkspaceIdRef.current,
      deckId: context.managerDecksEligible ? context.activeDeckId : null,
      demoProfileId:
        context.managerDecksEligible || dataWorkspaceIdRef.current !== DEMO_WORKSPACE_ID
          ? null
          : storedDemoProfile === "manufacturing" || storedDemoProfile === "project"
            ? storedDemoProfile
            : null,
      view: nextView,
    });
    setSceneSpatialSession((current) => {
      const workspaceId = dataWorkspaceIdRef.current;
      const deckId = context.managerDecksEligible ? context.activeDeckId : null;
      const demoProfileId =
        context.managerDecksEligible || workspaceId !== DEMO_WORKSPACE_ID
          ? null
          : storedDemoProfile === "manufacturing" || storedDemoProfile === "project"
            ? storedDemoProfile
            : null;
      const same =
        current.workspaceId === workspaceId &&
        current.deckId === deckId &&
        current.demoProfileId === demoProfileId;
      const merged = mergePresentationPositions({
        current: same ? current.positions : {},
        manualIds: same ? current.manualIds : [],
        proposed: null,
        action: "preserve",
      });
      return { workspaceId, deckId, demoProfileId, positions: merged.positions, manualIds: merged.manualIds };
    });
  }, [storedDemoProfile]);
  const selectTopologyPresentation = useCallback((
    topologyType: CanonicalTopologyType,
    hierarchy: boolean,
  ) => {
    if (topologyAnalysis == null) return;
    const projection = projectCanonicalTopology({ analysis: topologyAnalysis, topologyType, hierarchy });
    if (projection == null || projection.limitation != null || Object.keys(projection.positions).length === 0) return;
    const context = sceneDeckContextRef.current;
    setTopologySelection({
      key: topologyAnalysis.contextKey,
      type: topologyType,
      hierarchy,
      revalidation: "match",
    });
    setStageViewSession({
      workspaceId: dataWorkspaceIdRef.current,
      deckId: context.managerDecksEligible ? context.activeDeckId : null,
      demoProfileId: null,
      view: STAGE_PRESENTATION_VIEW,
    });
    const applied = mergePresentationPositions({
      current: {},
      manualIds: [],
      proposed: Object.fromEntries(Object.entries(projection.positions).map(([id, position]) => [id, { x: position.x, y: position.y }])),
      action: "apply",
    });
    setSceneSpatialSession({
      workspaceId: dataWorkspaceIdRef.current,
      deckId: context.managerDecksEligible ? context.activeDeckId : null,
      demoProfileId: null,
      positions: applied.positions,
      manualIds: applied.manualIds,
    });
  }, [topologyAnalysis]);
  const applyWorkspacePresentationAction = useCallback(
    async (
      action: NexoraConversationalWorkspaceActionPayload,
      resolvedTargetId: string | null,
    ): Promise<string | null> => {
      const current = interactionRef.current;
      const currentSubjectId =
        resolvedTargetId ??
        current.focusedSubject?.id ??
        current.selectedSubject?.id ??
        null;
      const sceneLabel = action.sceneName
        ? action.sceneName.replace(/\b\w/g, (letter) => letter.toUpperCase())
        : null;

      switch (action.action) {
        case "OPEN_DETAIL": {
          if (currentSubjectId) {
            const subject = resolveNexoraMVPInteractionSubject(
              currentSubjectId,
              dataRealityExperience.catalog,
            );
            setDetailLaunchReference(
              createSceneOrgCanonicalReference({
                canonicalId: currentSubjectId,
                kind:
                  subject?.kind === "decision"
                    ? "decision"
                    : subject?.kind === "execution"
                      ? "execution"
                      : "object",
                owner: "canonical MO/Object catalog",
              }),
            );
          }
          setActiveNav("Data");
          return "Opened Detail Workspace for the current canonical context.";
        }
        case "CLOSE_DETAIL":
          setActiveNav("Home");
          return "Closed Detail Workspace.";
        case "SHOW_RIGHT_DETAILS":
          selectAdvisorTab("Insight");
          setRightPanelChrome((chrome) =>
            chrome.collapsed
              ? updateSceneOrgRightPanelChrome(chrome, {
                  kind: "TOGGLE_COLLAPSE",
                })
              : chrome,
          );
          return "Showing contextual details.";
        case "OPEN_ADVISOR":
          selectAdvisorTab("Assist");
          setRightPanelChrome((chrome) =>
            chrome.collapsed
              ? updateSceneOrgRightPanelChrome(chrome, {
                  kind: "TOGGLE_COLLAPSE",
                })
              : chrome,
          );
          return "Opened Advisor.";
        case "COLLAPSE_RIGHT":
          setRightPanelChrome((chrome) =>
            chrome.collapsed
              ? chrome
              : updateSceneOrgRightPanelChrome(chrome, {
                  kind: "TOGGLE_COLLAPSE",
                }),
          );
          return "Collapsed the right panel.";
        case "SHOW_ACTIVITY":
          setActiveNav("Journal");
          return "Showing recent recorded activity.";
        case "SAVE_SCENE": {
          const recordSave = (result: SavedScenePersistenceResult, message: string) => {
            sceneSaveOutcomeRef.current = result;
            return message;
          };
          if (!sceneLabel) {
            return recordSave(
              { persisted: false, reason: "Enter a scene name before saving." },
              "Name the scene you want to save.",
            );
          }
          const sceneContext = sceneDeckContextRef.current;
          if (sceneContext.managerDecksEligible && !sceneContext.deckActive) {
            return recordSave(
              { persisted: false, reason: "Choose an active Deck before saving a scene." },
              "Choose an active Deck before saving a scene.",
            );
          }
          const catalogSubjectId = resolveSceneOrgSavedSceneCaptureId({
            focusedSubjectId: current.focusedSubject?.id ?? null,
            selectedSubjectId: current.selectedSubject?.id ?? null,
            resolvedReferentId: resolvedTargetId,
          });
          const catalogSubject = catalogSubjectId
            ? resolveNexoraMVPInteractionSubject(
                catalogSubjectId,
                dataRealityExperience.catalog,
              )
            : null;
          const authorizedDataObjectId =
            sceneContext.selectedDataObjectId != null &&
            sceneContext.authorizedObjectIds.includes(sceneContext.selectedDataObjectId)
              ? sceneContext.selectedDataObjectId
              : null;
          const savedSceneSubjectId = catalogSubject
            ? catalogSubjectId
            : authorizedDataObjectId;
          const references = savedSceneSubjectId
            ? Object.freeze([
                createSceneOrgCanonicalReference({
                  canonicalId: savedSceneSubjectId,
                  kind:
                    catalogSubject?.kind === "decision"
                      ? "decision"
                      : catalogSubject?.kind === "execution"
                        ? "execution"
                        : "object",
                  owner: "canonical MO/Object catalog",
                }),
              ])
            : Object.freeze([]);
          const sceneOwnerId = readLiveExecutiveDataWorkspaceId();
          const ownerDeckId = sceneContext.managerDecksEligible ? sceneContext.activeDeckId : null;
          const collectionOwner = {
            managerWorkspaceId: sceneOwnerId,
            ownerDeckId,
            demoProfileId: sceneOwnerId === DEMO_WORKSPACE_ID ? storedDemoProfile : null,
          };
          const requestedUpdate = action.sceneId
            ? savedScenesRef.current.find((candidate) =>
              candidate.sceneId === action.sceneId && sameSceneOrgSavedSceneCollection(candidate, collectionOwner),
            ) ?? null
            : null;
          if (!requestedUpdate && savedSceneNameTaken(
            savedScenesRef.current,
            sceneLabel,
            { managerWorkspaceId: sceneOwnerId, ownerDeckId },
          )) {
            return recordSave(
              { persisted: false, reason: "A scene with that name already exists in this deck. Choose another name." },
              `A scene named ${sceneLabel} already exists in this deck.`,
            );
          }
          const requestedSceneId = `scene-${action.sceneName
            ?.toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")}`;
          const sceneId = requestedUpdate?.sceneId ?? allocateSceneOrgSavedSceneId({
            requestedSceneId,
            scenes: savedScenesRef.current,
            managerWorkspaceId: sceneOwnerId,
            ownerDeckId,
            demoProfileId: sceneOwnerId === DEMO_WORKSPACE_ID ? storedDemoProfile : null,
          });
          const capturedSpatial = captureSceneOrgSavedSceneSpatialState(sceneContext.visibleSpatial);
          if (!capturedSpatial.ok) {
            return recordSave(
              { persisted: false, reason: "A stage position is outside the saved layout area, so the scene was not saved." },
              `I couldn't durably save ${sceneLabel}; the previous Saved Scenes are unchanged.`,
            );
          }
          const previousScene = savedScenesRef.current.find((candidate) => candidate.sceneId === sceneId);
          const sceneName = previousScene && requestedUpdate ? previousScene.name : sceneLabel;
          const sceneKind = previousScene?.kind === "DEFAULT_MANAGER" ? "DEFAULT_MANAGER" : "SAVED";
          const scene = createSceneOrgSavedScene({
            sceneId,
            name: sceneName,
            revision: previousScene ? readSceneContentRevision(previousScene) : undefined,
            kind: sceneKind,
            sceneIntentType: "manager-view",
            managerWorkspaceId: sceneOwnerId,
            ownerDeckId,
            demoProfileId: sceneOwnerId === DEMO_WORKSPACE_ID ? storedDemoProfile : null,
            canonicalReferences: previousScene ? previousScene.canonicalReferences : references,
            layout: {
              presentationDepth: current.presentationState,
              leftRegion: "management",
              rightRegion: rightPanelChrome.collapsed
                ? "collapsed"
                : "contextual",
              detailWorkspace: activeNav === "Data" ? "open" : "closed",
            },
            spatialState: capturedSpatial.spatialState,
            stageView: sceneContext.stageView === ORGANIZATIONAL_SOLAR_VIEW
              ? ORGANIZATIONAL_SOLAR_VIEW
              : sceneContext.stageView === DECISION_SOLAR_VIEW
                ? DECISION_SOLAR_VIEW
                : sceneContext.stageView === CAUSAL_INVESTIGATION_VIEW
                  ? CAUSAL_INVESTIGATION_VIEW
                  : sceneContext.stageView === MANAGEMENT_MAP_VIEW
                    ? MANAGEMENT_MAP_VIEW
                    : sceneContext.stageView === PERFORMANCE_SOLAR_VIEW
                      ? PERFORMANCE_SOLAR_VIEW
                      : null,
            causalSelection: sceneContext.stageView === CAUSAL_INVESTIGATION_VIEW && ownerDeckId
              ? readCausalInvestigationUiSelection(sceneOwnerId, ownerDeckId)
              : null,
            topologyPresentation: sceneContext.topologyPresentation,
          });
          const contextStillOwns = () =>
            dataWorkspaceIdRef.current === sceneOwnerId &&
            (!sceneContext.managerDecksEligible ||
              sceneDeckContextRef.current.activeDeckId === ownerDeckId);
          if (
            previousScene
            && previousScene.name === scene.name
            && previousScene.kind === scene.kind
            && savedSceneRecordLayoutKey(previousScene) === savedSceneRecordLayoutKey(scene)
          ) {
            if (contextStillOwns()) setActiveSavedSceneId(sceneId);
            return recordSave(
              { persisted: true },
              `Saved ${scene.name} as view and canonical reference metadata.`,
            );
          }
          const nextScenes = Object.freeze([
            ...savedScenesRef.current.filter(
              (candidate) => candidate.sceneId !== sceneId,
            ),
            scene,
          ]);
          if (!(deploymentMode === "hosted" && isCustomerHostedWorkspaceId(sceneOwnerId))) {
            const persistence = await coordinateWorkspaceMutation({ workspaceId: sceneOwnerId }, () => mergePersistSceneOrgSavedScenes([scene]));
            if (persistence.reason === "revision-conflict") {
              setSavedSceneConflict(SAVED_SCENE_STALE_MESSAGE);
              return recordSave({ persisted: false, reason: SAVED_SCENE_STALE_MESSAGE }, SAVED_SCENE_STALE_MESSAGE);
            }
            if (!persistence.persisted) {
              return recordSave(
                { persisted: false, reason: "The scene could not be stored. Your name is unchanged. Try again." },
                `I couldn't durably save ${sceneLabel}; the previous Saved Scenes are unchanged.`,
              );
            }
            setSavedSceneConflict(null);
            const visibleScenes = persistence.scenes ?? nextScenes;
            savedScenesRef.current = visibleScenes;
            setSavedScenes(visibleScenes);
            if (contextStillOwns()) setActiveSavedSceneId(sceneId);
            return recordSave(
              { persisted: true },
              `Saved ${sceneLabel} as view and canonical reference metadata.`,
            );
          }
          try {
            await saveHostedOperations(sceneOwnerId, {
              scenes: nextScenes.filter((candidate) => candidate.managerWorkspaceId === sceneOwnerId),
            });
          } catch {
            return recordSave(
              { persisted: false, reason: "The scene could not be stored. Your name is unchanged. Try again." },
              `I couldn't durably save ${sceneLabel}; the previous Saved Scenes are unchanged.`,
            );
          }
          if (!contextStillOwns()) {
            return recordSave(
              { persisted: true },
              `Saved ${sceneLabel} for its original Deck. The active Deck changed before it could open.`,
            );
          }
          savedScenesRef.current = nextScenes;
          setSavedScenes(nextScenes);
          setActiveSavedSceneId(sceneId);
          setHostedOperationalPhase("ready");
          return recordSave(
            { persisted: true },
            `Saved ${sceneLabel} as view and canonical reference metadata.`,
          );
        }
        case "SHOW_SAVED_SCENES": {
          const sceneOwnerId = readLiveExecutiveDataWorkspaceId();
          const sceneContext = sceneDeckContextRef.current;
          const names = (sceneContext.managerDecksEligible
            ? listSceneOrgSavedScenesForDeck(
                savedScenesRef.current,
                sceneOwnerId,
                sceneContext.activeDeckId ?? "",
                sceneContext.deckActive ? "ACTIVE" : "ARCHIVED",
              )
            : listSceneOrgSavedScenesForManagerWorkspace(
                savedScenesRef.current,
                sceneOwnerId,
              )
          ).map((scene) => scene.name);
          if (names.length === 0) return "You don't have any saved scenes yet.";
          return `Saved scenes: ${names.join(", ")}.`;
        }
        case "OPEN_SCENE": {
          const sceneOwnerId = readLiveExecutiveDataWorkspaceId();
          const sceneContext = sceneDeckContextRef.current;
          const ownedScenes = sceneContext.managerDecksEligible
            ? listSceneOrgSavedScenesForDeck(
                savedScenesRef.current,
                sceneOwnerId,
                sceneContext.activeDeckId ?? "",
                sceneContext.deckActive ? "ACTIVE" : "ARCHIVED",
              )
            : listSceneOrgSavedScenesForManagerWorkspace(
                savedScenesRef.current,
                sceneOwnerId,
              );
          const access = resolveSceneOrgSavedSceneAccess(ownedScenes, {
            sceneId: action.sceneId,
            phrase: action.sceneName,
            hydrationStatus: savedSceneHydration.status,
          });
          setSavedSceneAccessResolution(access);
          if (access.status === "pending") {
            return "Saved scenes are still loading.";
          }
          if (access.status === "ambiguous") {
            return `Which saved scene did you mean: ${access.candidates
              .map((candidate) => candidate.name)
              .join(" or ")}?`;
          }
          const scene = access.scene;
          if (!scene) {
            const assessment = assessSceneOrgSavedSceneOpen(
              savedScenesRef.current,
              action.sceneId,
              sceneOwnerId,
              sceneContext.managerDecksEligible ? sceneContext.activeDeckId : null,
            );
            if (assessment.status === "mismatch") {
              return `${assessment.scene?.name ?? "That saved scene"} belongs to another Manager Workspace.`;
            }
            if (assessment.status === "unassigned") {
              return `${assessment.scene?.name ?? "That saved scene"} has no Manager Workspace owner.`;
            }
            return `I couldn't find ${sceneLabel ?? "that saved scene"}.`;
          }
          const restoration = resolveDeckSavedSceneRestoration({
            references: scene.canonicalReferences,
            authorizedIds: sceneContext.authorizedObjectIds,
            loading: sceneContext.loading,
          });
          if (
            restoration.status === "loading" ||
            (scene.spatialState != null && sceneContext.loading)
          ) {
            return "Saved scene objects are still loading.";
          }
          const decisionSceneIds = scene.stageView === DECISION_SOLAR_VIEW &&
            sceneContext.managerDecksEligible &&
            sceneContext.activeDeckId != null
            ? projectDecisionSolar({
              workspaceId: sceneOwnerId,
              deckId: sceneContext.activeDeckId,
            }).nodes.map((node) => node.id)
            : [];
          const spatial = resolveAuthorizedSceneSpatialPositions({
            spatialState: scene.spatialState,
            authorizedIds: sceneContext.authorizedObjectIds.concat(
              decisionSceneIds,
              sceneContext.visibleSpatial.map((entry) => entry.canonicalObjectId),
            ),
          });
          const openedDeckId = sceneContext.activeDeckId;
          const resolved = resolveSceneOrgSavedScene(scene, (reference) => {
            if (!sceneContext.authorizedObjectIds.includes(reference.canonicalId)) return null;
            return resolveNexoraMVPInteractionSubject(
              reference.canonicalId,
              dataRealityExperience.catalog,
            ) ?? (
              sceneContext.managerDecksEligible
                ? { id: reference.canonicalId, kind: "data-object" as const }
                : null
            );
          });
          const liveSubject = resolved.live.find(
            (entry) => entry.content != null,
          )?.content ?? null;
          const restoredDataObjectId =
            liveSubject != null && "kind" in liveSubject && liveSubject.kind === "data-object"
              ? liveSubject.id
              : null;
          if (
            dataWorkspaceIdRef.current !== sceneOwnerId ||
            (sceneContext.managerDecksEligible &&
              sceneDeckContextRef.current.activeDeckId !== openedDeckId)
          ) {
            return "The Deck changed before this scene could open.";
          }
          const unavailableIds = Object.freeze([
            ...new Set([...restoration.unavailableIds, ...spatial.unavailableIds]),
          ]);
          const openedDemoProfile =
            sceneContext.managerDecksEligible || sceneOwnerId !== DEMO_WORKSPACE_ID
              ? null
              : storedDemoProfile === "manufacturing" || storedDemoProfile === "project"
                ? storedDemoProfile
                : null;
          const openedTopology = scene.topologyPresentation ?? null;
          const openedAnalysis = analyzeCanonicalTopology({
            workspaceId: sceneOwnerId,
            deckId: openedDeckId ?? "",
            contextKey: `${sceneOwnerId}:${sceneContext.managerDecksEligible ? openedDeckId ?? "" : ""}`,
            nodeIds: sceneContext.authorizedObjectIds,
            relationships: deckRelationshipGraphRef.current?.workspaceId === sceneOwnerId
              ? deckRelationshipGraphRef.current.relationships
              : [],
          });
          const openedMatch = openedTopology != null && openedAnalysis.candidates.some((candidate) =>
            candidate.topologyType === openedTopology && candidate.structuralStatus === "MATCH");
          setTopologySelection({
            key: openedAnalysis.contextKey,
            type: openedMatch ? openedTopology : null,
            hierarchy: openedMatch && openedAnalysis.candidates.some((candidate) =>
              candidate.topologyType === openedTopology && candidate.hierarchy && candidate.structuralStatus === "MATCH"),
            revalidation: openedTopology == null ? "none" : openedMatch ? "match" : "fallback",
          });
          if (
            scene.stageView === CAUSAL_INVESTIGATION_VIEW
            && scene.causalSelection
            && openedDeckId
          ) {
            publishCausalInvestigationUiSelection(sceneOwnerId, openedDeckId, scene.causalSelection);
          }
          setStageViewSession({
            workspaceId: sceneOwnerId,
            deckId: sceneContext.managerDecksEligible ? openedDeckId : null,
            demoProfileId: openedDemoProfile,
            view: scene.stageView === ORGANIZATIONAL_SOLAR_VIEW
              ? ORGANIZATIONAL_SOLAR_VIEW
              : scene.stageView === DECISION_SOLAR_VIEW
                ? DECISION_SOLAR_VIEW
                : scene.stageView === CAUSAL_INVESTIGATION_VIEW
                  ? CAUSAL_INVESTIGATION_VIEW
                  : scene.stageView === MANAGEMENT_MAP_VIEW
                    ? MANAGEMENT_MAP_VIEW
                    : scene.stageView === PERFORMANCE_SOLAR_VIEW
                      ? PERFORMANCE_SOLAR_VIEW
                      : STAGE_PRESENTATION_VIEW,
          });
          setSceneSpatialSession({
            workspaceId: sceneOwnerId,
            deckId: sceneContext.managerDecksEligible ? openedDeckId : null,
            demoProfileId: openedDemoProfile,
            positions: spatial.positions,
            manualIds: Object.keys(spatial.positions),
          });
          setSelectedDataObjectId(restoredDataObjectId);
          setInteraction((previous) => {
            const selected = liveSubject && restoredDataObjectId == null
              ? selectNexoraMVPInteractionSubject(
                  previous,
                  liveSubject.id,
                  dataRealityExperience.catalog,
                )
              : resetNexoraMVPObjectInteractionOverview(previous);
            const next = applyNexoraMVPPresentationStateChange(
              selected,
              liveSubject
                ? scene.layout.presentationDepth
                : NEXORA_MVP_DEFAULT_PRESENTATION_STATE,
            );
            setApplication((app) => applyInteractionToApplication(app, next));
            syncExecutiveContextFromRuntime(next, "runtime");
            setManagerObjectSession((session) =>
              activateManagerObjectFromClick(
                session,
                next.focusedSubject?.id ?? null,
              ),
            );
            setSavedSceneRestoration(
              Object.freeze({
                sceneId: scene.sceneId,
                status: resolved.status,
                requestedCanonicalId:
                  scene.canonicalReferences[0]?.canonicalId ?? null,
                restoredCanonicalId: restoredDataObjectId ?? resolved.restoredCanonicalId,
                requestedPresentationDepth: scene.layout.presentationDepth,
                resolvedPresentationDepth: next.presentationState,
                truthSource: "current-canonical-authorities" as const,
                unavailableIds,
              }),
            );
            return next;
          });
          setRightPanelChrome((chrome) =>
            Object.freeze({
              ...chrome,
              collapsed: scene.layout.rightRegion === "collapsed",
            }),
          );
          setActiveNav(
            scene.layout.detailWorkspace === "open" ? "Data" : "Home",
          );
          setActiveSavedSceneId(scene.sceneId);
          if (restoration.status === "partial" || spatial.unavailableIds.length > 0) {
            return `Opened ${scene.name} with the objects that are still authorized. Unavailable: ${unavailableIds.join(", ")}.`;
          }
          return resolved.status === "canonical-subject-missing" || restoration.status === "missing"
            ? `Opened ${scene.name} in Overview because its saved subject is no longer available.`
            : `Opened ${scene.name} using current live canonical content.`;
        }
        case "MAKE_DEFAULT_SCENE": {
          const sceneOwnerId = readLiveExecutiveDataWorkspaceId();
          const sceneContext = sceneDeckContextRef.current;
          if (sceneContext.managerDecksEligible && !sceneContext.deckActive) {
            return "Choose an active Deck before choosing a default scene.";
          }
          const targetSceneId = action.sceneId ?? activeSavedSceneId;
          const activeScene = savedScenesRef.current.find(
            (scene) => scene.sceneId === targetSceneId,
          );
          const collectionOwner = {
            managerWorkspaceId: sceneOwnerId,
            ownerDeckId: sceneContext.managerDecksEligible ? sceneContext.activeDeckId : null,
            demoProfileId: sceneOwnerId === DEMO_WORKSPACE_ID ? storedDemoProfile : null,
          };
          if (
            !activeScene ||
            !sameSceneOrgSavedSceneCollection(activeScene, collectionOwner)
          ) {
            return "Save or open a scene before making it the default.";
          }
          const nextScenes = Object.freeze(
            savedScenesRef.current.map((scene) =>
              !sameSceneOrgSavedSceneCollection(scene, collectionOwner) ||
              !demoProfileMutationAllowed(scene.managerWorkspaceId, scene.demoProfileId)
                ? scene
                : createSceneOrgSavedScene({
                    ...scene,
                    kind: scene.sceneId === targetSceneId ? "DEFAULT_MANAGER" : "SAVED",
                  }),
            ),
          );
          if (deploymentMode === "hosted" && isCustomerHostedWorkspaceId(sceneOwnerId)) {
            try {
              await saveHostedOperations(sceneOwnerId, {
                scenes: nextScenes.filter((scene) => scene.managerWorkspaceId === sceneOwnerId),
              });
            } catch {
              return "I couldn't durably change the default Scene; the previous Saved Scenes are unchanged.";
            }
            savedScenesRef.current = nextScenes;
            setSavedScenes(nextScenes);
            setHostedOperationalPhase("ready");
            return "Made the current saved scene the default view.";
          }
          const persistence = await coordinateWorkspaceMutation({ workspaceId: sceneOwnerId }, () => mergePersistSceneOrgSavedScenes(
            nextScenes.filter((scene, index) => scene.kind !== savedScenesRef.current[index]?.kind),
          ));
          if (persistence.reason === "revision-conflict") {
            setSavedSceneConflict(SAVED_SCENE_STALE_MESSAGE);
            return SAVED_SCENE_STALE_MESSAGE;
          }
          setSavedSceneConflict(null);
          if (!persistence.persisted) {
            return "I couldn't durably change the default Scene; the previous Saved Scenes are unchanged.";
          }
          const visibleScenes = persistence.scenes ?? nextScenes;
          savedScenesRef.current = visibleScenes;
          setSavedScenes(visibleScenes);
          return "Made the current saved scene the default view.";
        }
      }
    },
    [
      activeNav,
      activeSavedSceneId,
      dataRealityExperience.catalog,
      rightPanelChrome.collapsed,
      deploymentMode,
      savedSceneHydration.status,
      selectAdvisorTab,
      syncExecutiveContextFromRuntime,
    ],
  );

  const onSubmitConversationalUtterance = useCallback(
    async (utterance: string, subjectReference?: NexoraRuntimeSubjectReference | null) => {
      const requestScope = advisorManagementScopeRef.current;
      const askedSubject = advisorVisibleSubjectRef.current;
      const setConversationalMessages = (
        update:
          | readonly NexoraConversationalMessage[]
          | ((current: readonly NexoraConversationalMessage[]) => readonly NexoraConversationalMessage[]),
      ) => {
        writeAdvisorMessages(requestScope, (current) => {
          const next = typeof update === "function" ? update(current) : update;
          return stampAdvisorTurnMessages(current, next, askedSubject);
        });
      };
      const trimmed = utterance.trim();
      if (!trimmed || conversationalProcessingRef.current) return;
      const rememberedSubject = subjectReference ?? followUpSubjectReference({
        utterance: trimmed,
        remembered: latestAskedSubjectRef.current,
        workspaceId: dataWorkspaceIdRef.current,
        deckId: sceneDeckContextRef.current.activeDeckId,
      });
      const visibleObjectId = advisorVisibleSubjectRef.current?.canonicalObjectId ?? null;
      const visibleObjectSubject = !rememberedSubject
        && visibleObjectId
        && usesVisibleOrganizationalSubject(trimmed)
        ? Object.freeze({
          workspaceId: dataWorkspaceIdRef.current,
          deckId: sceneDeckContextRef.current.activeDeckId,
          kind: "organizational-object" as const,
          canonicalObjectId: visibleObjectId,
          sourceId: null,
          label: advisorVisibleSubjectRef.current?.title ?? "Object",
          intent: "explain" as const,
        })
        : null;
      const carriedSubject = rememberedSubject ?? visibleObjectSubject;
      if (subjectReference) latestAskedSubjectRef.current = subjectReference;
      const deckId = sceneDeckContextRef.current.activeDeckId;
      const deckDatasetIds = deckId
        ? listManagerDeckDatasetIds(dataWorkspaceIdRef.current, deckId).filter((id) => id.startsWith("csv:"))
        : [];
      const selectedSourceId = analyticalSelectedSourceRef.current;
      const activeSourceId = activeCsvImport?.sourceContextId?.startsWith("csv:")
        && deckDatasetIds.includes(activeCsvImport.sourceContextId)
        ? activeCsvImport.sourceContextId
        : selectedSourceId && deckDatasetIds.includes(selectedSourceId)
          ? selectedSourceId
          : deckDatasetIds.length === 1
            ? deckDatasetIds[0]!
            : null;
      const activeSource = activeSourceId
        ? getCsvRealDataImport(dataWorkspaceIdRef.current, activeSourceId)
        : null;
      const deckDatasetSubject = !carriedSubject
        && activeSource
        && recognizesNexoFamilyAdvisorInquiry(trimmed)
        && deckId
        ? Object.freeze({
          workspaceId: dataWorkspaceIdRef.current,
          deckId,
          kind: "data-source" as const,
          canonicalObjectId: null,
          sourceId: activeSource.sourceContextId,
          label: activeSource.prepared.fileName,
          intent: "explain" as const,
        })
        : null;
      const routedSubject = carriedSubject ?? deckDatasetSubject;
      conversationalProcessingRef.current = true;
      setConversationalProcessing(true);
      conversationalMessageSeqRef.current += 1;
      const seed = `cc5-${conversationalMessageSeqRef.current}`;
      const managerMessage: NexoraConversationalMessage = Object.freeze({
        id: `${seed}-manager`,
        role: "manager",
        text: trimmed,
      });
      setConversationalMessages((messages) =>
        Object.freeze([...messages, managerMessage]).slice(-20),
      );
      try {
        const retained = retainedParetoRef.current;
        const namedCsv = /\.csv\b/i.test(trimmed);
        const unsupported = answerUnsupportedAnalyticalRequest(trimmed);
        if (unsupported) {
          setConversationalMessages((messages) => Object.freeze([...messages, Object.freeze({
            id: `${seed}-nexora`,
            role: "nexora" as const,
            text: unsupported,
            status: "no-op" as const,
          })]).slice(-20));
          lastManagerUtteranceRef.current = trimmed;
          return;
        }
        const managementAnswer = answerAdvisorManagementQuestion({
          utterance: trimmed,
          workspaceId: dataWorkspaceIdRef.current,
          deckId: sceneDeckContextRef.current.activeDeckId,
          entityType: managementSubjectRef.current?.entityType ?? null,
          canonicalId: managementSubjectRef.current?.canonicalId ?? null,
        });
        if (managementAnswer) {
          setConversationalMessages((messages) => Object.freeze([...messages, Object.freeze({
            id: `${seed}-nexora`,
            role: "nexora" as const,
            text: managementAnswer,
            status: "no-op" as const,
          })]).slice(-20));
          lastManagerUtteranceRef.current = trimmed;
          return;
        }
        const followUp = answerExistingAnalyticalFollowUp({
          presentation: retained,
          utterance: trimmed,
          workspaceId: dataWorkspaceIdRef.current,
          deckId,
        });
        const deicticChart = followUp?.restoreChart === true && !namedCsv;
        if (followUp && (!recognizesNexoFamilyAdvisorInquiry(trimmed) || deicticChart)) {
          if (followUp.restoreChart && retained) setParetoPresentation(retained);
          setConversationalMessages((messages) => Object.freeze([...messages, Object.freeze({
            id: `${seed}-nexora`,
            role: "nexora" as const,
            text: followUp.text,
            status: "no-op" as const,
          })]).slice(-20));
          lastManagerUtteranceRef.current = trimmed;
          return;
        }
        const semanticReply = resolveNcaCsvSemanticReply(managerObjectSessionRef.current, trimmed);
        const dataKind = classifyAdvisorDataConversation(trimmed);
        const contentOwnsPendingEscape = [
          "field-coverage",
          "field-values",
          "analytical-capability",
          "evidence-relevance",
          "bounded-interpretation",
          "production-performance",
          "production-unavailable",
          "inventory",
          "csv-availability",
          "explain-all-csv",
          "object-provenance",
          "specific-source",
        ].includes(dataKind ?? "");
        if (semanticReply && csvSemanticResolverRef.current && !contentOwnsPendingEscape) {
          const semanticResult = csvSemanticResolverRef.current(trimmed);
          csvSemanticResolverRef.current = null;
          setManagerObjectSession(semanticReply.nextSession);
          managerObjectSessionRef.current = semanticReply.nextSession;
          setConversationalMessages((messages) => Object.freeze([...messages, Object.freeze({
            id: `${seed}-nexora`,
            role: "nexora" as const,
            text: semanticResult.acknowledgement,
            status: semanticResult.resolved ? "applied" as const : "no-op" as const,
          })]).slice(-20));
          lastManagerUtteranceRef.current = trimmed;
          return;
        }
        if (semanticReply && !csvSemanticResolverRef.current && !contentOwnsPendingEscape) {
          const closed = endNcaCsvSemanticClarification(managerObjectSessionRef.current);
          setManagerObjectSession(closed);
          managerObjectSessionRef.current = closed;
          setConversationalMessages((messages) => Object.freeze([...messages, Object.freeze({
            id: `${seed}-nexora`,
            role: "nexora" as const,
            text: "That clarification is no longer open.",
            status: "no-op" as const,
          })]).slice(-20));
          lastManagerUtteranceRef.current = trimmed;
          return;
        }
        const selectedDataObject = selectedDataObjectId
          ? csvDataObjects.find((entry) => entry.id === selectedDataObjectId) ?? null
          : null;
        const selectedDataSource = selectedDataObject
          ? committedCsvImports.find((entry) => entry.sourceContextId === selectedDataObject.sourceId) ?? null
          : null;
        if (selectedDataObject && selectedDataSource) {
          const removalAnswer = answerCsvSourceRemovalInquiry({
            impact: analyzeCsvSourceRemovalImpact({
              source: selectedDataSource,
              peers: committedCsvImports,
              activeSourceContextId: activeCsvImport?.sourceContextId ?? null,
            }),
            utterance: trimmed,
          });
          if (removalAnswer) {
            if (removalAnswer.intent === "request-review") {
              setCsvRemovalReviewSourceId(selectedDataSource.sourceContextId);
              setActiveNav("Data");
            }
            if (removalAnswer.intent === "cancel-review") {
              setCsvRemovalReviewSourceId(null);
            }
            setConversationalMessages((messages) => Object.freeze([...messages, Object.freeze({
              id: `${seed}-nexora`,
              role: "nexora" as const,
              text: removalAnswer.text,
              status: "no-op" as const,
            })]).slice(-20));
            lastManagerUtteranceRef.current = trimmed;
            return;
          }
          const dataObjectAnswer = answerNexoraDecisionTheatreDataObjectInquiry({
            dataObject: selectedDataObject,
            review: selectedDataSource.prepared.mapping,
            utterance: trimmed,
          });
          const libraryOwns = [
            "inventory",
            "csv-availability",
            "source-inventory",
            "concept-data",
            "concept-data-source",
            "explain-all-csv",
            "pending-inventory",
            "capability-csv",
            "existing-data-bridge",
            "field-coverage",
            "field-values",
            "analytical-capability",
            "evidence-relevance",
            "bounded-interpretation",
            "production-performance",
            "production-unavailable",
            "specific-source",
          ].includes(classifyAdvisorDataConversation(trimmed) ?? "");
          if (dataObjectAnswer && !libraryOwns && !isStageMembershipQuestion(trimmed) && !recognizesNexoFamilyAdvisorInquiry(trimmed)) {
            setConversationalMessages((messages) => Object.freeze([...messages, Object.freeze({
              id: `${seed}-nexora`,
              role: "nexora" as const,
              text: dataObjectAnswer,
              status: "no-op" as const,
            })]).slice(-20));
            lastManagerUtteranceRef.current = trimmed;
            return;
          }
        }
        // DATA-ADV and CSV field Q&A are owned by CC:5 (same as isolated).
        // A live-only early return skipped NCA / continuity / executive writes
        // and let an older Scenario referent outrank a newer explicit Problem.
        // LLM-MVP:2 keeps this deterministic CSV semantic return. It does not
        // open a second LLM participant or context authority. Grounding stays on CC:5.
        if (activeCsvImport) {
          const libraryClass = classifyAdvisorDataConversation(trimmed);
          const deicticFollowUp =
            /\b(?:it|that|this)\b/i.test(trimmed) &&
            !/\b(?:csv|file|source|data|field|column)\b/i.test(trimmed);
          if (!libraryClass && !deicticFollowUp && !recognizesNexoFamilyAdvisorInquiry(trimmed)) {
            const semanticAnswer = answerCsvSemanticInquiry({
              review: activeCsvImport.prepared.mapping,
              fileName: activeCsvImport.prepared.fileName,
              utterance: trimmed,
              priorFieldId: csvSemanticConversationFieldRef.current,
            });
            if (semanticAnswer) {
              csvSemanticConversationFieldRef.current = semanticAnswer.fieldId;
              setConversationalMessages((messages) => Object.freeze([...messages, Object.freeze({
                id: `${seed}-nexora`,
                role: "nexora" as const,
                text: semanticAnswer.text,
                status: "no-op" as const,
              })]).slice(-20));
              lastManagerUtteranceRef.current = trimmed;
              return;
            }
          }
        }
        // Let the restrained sending state paint before deterministic CC work.
        await new Promise<void>((resolve) => setTimeout(resolve, 80));
        const previous = interactionRef.current;
        const subjects = projectManagerObjectConversationalSubjects(
          dataRealityExperience.catalog,
        );
        const turnNow = new Date().toISOString();
        const historicalSnapshot =
          dataRealityExperience.runtimeState.sourceReality.certifiedAdvisorResult.dataRealitySnapshot;
        const historicalObservations = collectLiveHistoricalObservations({
          snapshotKpis: historicalSnapshot.kpis,
          datasetId: historicalSnapshot.datasetId,
          managerWorkspaceId: dataWorkspaceIdRef.current,
        });

        const result = executeNexoraConversationalExperience({
          utterance: trimmed,
          executiveContext: executiveContextRef.current,
          conversationContext: toNexoraConversationContextSnapshot(
            executiveContextRef.current,
          ),
          activeStageContext: Object.freeze({
            focusedSubjectId: previous.focusedSubject?.id ?? null,
            selectedSubjectId: previous.selectedSubject?.id ?? null,
          }),
          allowActiveStageContext: false,
          executiveSubjects: subjects,
          runtimeState: previous,
          catalog: dataRealityExperience.catalog,
          lastAppliedCommandId: lastConversationalCommandIdRef.current,
          messageIdSeed: seed,
          scenarioSession,
          decisionSession,
          decisionRuntime: decisionRuntime.adapter,
          executionRuntime,
          decisionCommittedAt: turnNow,
          historicalAnchorIso: turnNow,
          selectedPeriod: historicalLensRange(timelineLens, turnNow),
          advisorDataWorkspaceId: dataWorkspaceIdRef.current,
          subjectReference: routedSubject,
          historicalRead: ({ subjectId, subjectLabel, range }) => {
            const decisions = decisionRuntime.adapter.listDecisions();
            const executions = executionRuntime.listExecutions();
            const managerWorkspaceId = dataWorkspaceIdRef.current;
            return readCanonicalHistoricalPresentation({
              subjectId,
              subjectLabel,
              decisions: selectTimelineRecordsForManagerWorkspace(decisions, managerWorkspaceId),
              executions: selectTimelineRecordsForManagerWorkspace(executions, managerWorkspaceId),
              observations: historicalObservations,
              outcomeCaptures: selectTimelineCapturesForManagerWorkspace(
                listCapturedObservations(),
                decisions,
                executions,
                managerWorkspaceId,
              ),
              learnings: selectTimelineRecordsForManagerWorkspace(
                listSupportedGroundedLearningForSubject({
                  workspaceId: managerWorkspaceId,
                  subjectId,
                }),
                managerWorkspaceId,
              ),
              range,
            });
          },
          advisorGrounding: conversationalAdvisorGroundingRef.current,
          savedScenes: savedScenesRef.current,
          savedSceneHydrationStatus: savedSceneHydration.status,
          pendingTurnExpectation:
            executiveContextRef.current.pendingTurnExpectation,
          previousUtterance: lastManagerUtteranceRef.current,
          previousManagerObjectSession: managerObjectSessionRef.current,
          previousEntranceSession: entranceSession,
          previousGuidedAttention: guidedAttentionRef.current,
          previousVisualView: visualViewRef.current,
          mountedGuidedAttentionTargets: Object.freeze([
            "DATA_ENTRY",
            "STAGE",
            ...(canStepBackRef.current ? (["BACK_CONTROL"] as const) : []),
          ]) as readonly NexoraGuidedAttentionTarget[],
          attentionNowMs: Date.now(),
          reducedMotion:
            typeof window !== "undefined" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          theatreDecisionReviewOpen: decisionReviewOpen,
          theatreProposedCandidateId: proposedCandidateId,
          nmiAdvisorBundle: nmiLiveRef.current.advisorBundle,
          stageDataObjects: stageDataObjectsRef.current,
        });
        const presented = await completeNexoraLlmManagerPresentation(result, {
          deploymentMode,
          principal: session.authenticated && session.userId ? { userId: session.userId } : null,
          workspaceId: deploymentMode === "hosted" ? readHostedLlmWorkspaceId() : null,
        });

        const workspaceCommand = result.commandResult?.command;
        const workspaceResponse =
          result.runtimeResult?.status === "applied" &&
          workspaceCommand?.kind === "workspace-presentation" &&
          workspaceCommand.workspaceAction
            ? await applyWorkspacePresentationAction(
                workspaceCommand.workspaceAction,
                workspaceCommand.primaryTargetId,
              )
            : null;

        lastManagerUtteranceRef.current = trimmed;
        setConversationalMessages((msgs) =>
          Object.freeze([
            ...msgs,
            workspaceResponse
              ? Object.freeze({
                  ...presented.nexoraMessage,
                  text: workspaceResponse,
                  status: "applied" as const,
                })
              // LLM-MVP:FINAL: nexoraMessage.text is governed M via CC and/or server completion.
              : presented.nexoraMessage,
          ]).slice(-20),
        );
        setExecutiveContext(result.nextExecutiveContext);
        if (result.nextEntranceSession) {
          setEntranceSession(result.nextEntranceSession);
          writeStoredEntranceIdentity(result.nextEntranceSession.identity);
        }
        if (result.guidedAttention) {
          setGuidedAttention(result.guidedAttention);
        }
        const previousVisualView = visualViewRef.current;
        if (result.visualView) {
          setVisualView(result.visualView);
        }
        setVisualizationRoute(result.visualizationRoute ?? null);
        if (result.paretoDirectorPresentation) retainedParetoRef.current = result.paretoDirectorPresentation;
        setParetoPresentation(result.paretoDirectorPresentation ?? null);
        setAnalyticalChartPresentation(result.paretoDirectorPresentation ? null : result.analyticalChartPresentation ?? null);
        const acceptedVisualPresentation = nexoraMVPAcceptedVisualPresentationChanged(
          previousVisualView,
          result.visualView,
        );
        const completeOperationIfVisual = (
          state: typeof previous,
        ) => completeNexoraMVPOperationPresentation(state, acceptedVisualPresentation);
        if (result.nextScenarioSession) {
          setScenarioSession(result.nextScenarioSession);
        }
        if (result.nextDecisionSession) {
          setDecisionSession(result.nextDecisionSession);
        }
        // CC:10R.1 — Stage/flowDomain Decision projection from canonical Runtime.
        // Status changes do not steal Stage focus (interaction only updates when shouldCommitRuntime).
        setFlowDomain((current) => {
          const projected = projectNexoraMVPFlowExecutionsFromCanonicalRuntime(
            projectNexoraMVPFlowDecisionsFromCanonicalRuntime(
              permitProductFixtures ? current : createEmptyNexoraMVPFlowDomainState(),
              decisionRuntime.adapter,
            ),
            executionRuntime,
          );
          return permitProductFixtures
            ? projected
            : containNexoraMVPFlowDomainForManagerWorkspace(projected, {
                workspaceId: dataWorkspaceId,
                decisions: decisionRuntime.adapter.listDecisions(),
                executions: executionRuntime.listExecutions(),
              });
        });
        setDecisionRevision((value) => value + 1);
        setExecutionRevision((value) => value + 1);
        setConversationalLastTrace(result.trace);
        const shownInvestigation = result.directorPlan?.investigation;
        if (shownInvestigation && result.directorPlan) {
          const workspaceId = dataWorkspaceId;
          const plan = result.directorPlan;
          void coordinateWorkspaceMutation({ workspaceId }, () =>
            commitNexoCausePresentation(workspaceId, plan),
          ).then((opened) => {
            if (!opened) return;
            const destinationScope = [
              workspaceId,
              dataWorkspaceId === DEMO_WORKSPACE_ID && isDemoProfileId(storedDemoProfile) ? storedDemoProfile : "",
              shownInvestigation.deckId,
              String(csvImportStoreVersion),
            ].join("|");
            setAdvisorMessageLog((log) => replaceAdvisorMessagesForScope(
              log,
              destinationScope,
              advisorMessagesForScope(log, requestScope),
            ));
            setStageViewSession({
              workspaceId,
              deckId: shownInvestigation.deckId,
              demoProfileId: null,
              view: CAUSAL_INVESTIGATION_VIEW,
            });
          }).catch(() => undefined);
        }
        setEcaActionPlan(result.ecaActionPlan ?? null);
        setEcaInitiativeJudgment(result.ecaInitiativeJudgment ?? null);
        setEcaInformationNeedJudgment(result.ecaInformationNeedJudgment ?? null);
        setEcaAnswerIntakeJudgment(result.ecaAnswerIntakeJudgment ?? null);
        setEcaDialogueStrategy(result.ecaDialogueStrategy ?? null);
        setEcaRecommendationJudgment(result.ecaRecommendationJudgment ?? null);
        setEcaCommitmentJudgment(result.ecaCommitmentJudgment ?? null);
        setEcaExecutionReadinessJudgment(result.ecaExecutionReadinessJudgment ?? null);
        setEcaLiveExecutionJudgment(result.ecaLiveExecutionJudgment ?? null);
        setEcaOutcomeJudgment(result.ecaOutcomeJudgment ?? null);
        const dataInquiryAfter = answerAdvisorDataInquiry({
          workspaceId: dataWorkspaceIdRef.current,
          utterance: trimmed,
          dialogue: result.managerObjectTurn.session.advisorDataDialogue ?? advisorDataDialogueRef.current,
          focusedObjectLabel: previous.focusedSubject?.label ?? null,
          conversationContinuity: result.managerObjectTurn.session.conversationContinuity ?? null,
          selectedPeriod: historicalLensRange(timelineLens, turnNow),
        });
        setDataAdvDiagnostics(dataInquiryAfter?.diagnostics ?? null);
        if (result.managerObjectTurn.session.advisorDataDialogue) {
          advisorDataDialogueRef.current = result.managerObjectTurn.session.advisorDataDialogue;
        }
        setEcaLearningClosureJudgment(result.ecaLearningClosureJudgment ?? null);
        ecaWorkingContextRef.current = result.ecaWorkingContext ?? null;
        setManagerObjectSession(result.managerObjectTurn.session);
        if (dataInquiryAfter?.clarification) {
          const need = dataInquiryAfter.clarification;
          csvSemanticResolverRef.current = (nextUtterance) => applyAdvisorDataSemanticClarification(
            dataWorkspaceIdRef.current,
            need.sourceContextId,
            need.fieldId,
            nextUtterance,
          );
          if (result.managerObjectTurn.session.ncaConversationState?.pendingQuestion?.purpose !== "csv-semantic-clarification") {
            const nextSession = beginNcaCsvSemanticClarification(
              result.managerObjectTurn.session,
              need,
            );
            setManagerObjectSession(nextSession);
            managerObjectSessionRef.current = nextSession;
          }
        }
        if (
          result.ncaPost4Comparison &&
          result.ncaPost4Comparison.candidateSet.candidateIds.length >= 2
        ) {
          setComparisonAuthority(
            Object.freeze({
              preferredCandidateId: result.ncaPost4Comparison.preferredCandidateId,
              statement: result.ncaPost4Comparison.response,
              source: "NCA-POST:4",
              evidenceState: result.ncaPost4Comparison.evidenceState,
            }),
          );
        } else if (!result.managerObjectTurn.session.ncaConversationState?.activeComparison) {
          setComparisonAuthority(null);
          setComparisonLevel("choice");
        }

        const activeComparison =
          result.managerObjectTurn.session.ncaConversationState
            ?.activeComparison;
        const comparisonRequiresStageReferentRelease =
          activeComparison != null &&
          activeComparison.candidateIds.length >= 2;

        if (comparisonRequiresStageReferentRelease) {
          const comparisonState = completeOperationIfVisual(
            resetNexoraMVPObjectInteractionOverview(result.nextRuntimeState),
          );
          setInteraction(comparisonState);
          setApplication((app) =>
            applyInteractionToApplication(app, comparisonState),
          );
        } else if (result.shouldCommitRuntime && workspaceResponse == null) {
          lastConversationalCommandIdRef.current =
            result.commandResult?.command?.commandId ??
            lastConversationalCommandIdRef.current;
          const education = stageEducationOf(result.nextEntranceSession);
          const reducedMotion =
            typeof window !== "undefined" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          if (
            education.focusDemonstrated &&
            education.state === "AWAITING_FOCUS" &&
            !reducedMotion
          ) {
            const overview = completeOperationIfVisual(
              Object.freeze({
                ...result.nextRuntimeState,
                mode: "overview" as const,
                focusedSubject: null,
                selectedSubject: null,
              }),
            );
            setInteraction(overview);
            setApplication((app) => applyInteractionToApplication(app, overview));
            requestAnimationFrame(() => {
              const next = completeOperationIfVisual(result.nextRuntimeState);
              setInteraction(next);
              setApplication((app) => applyInteractionToApplication(app, next));
            });
          } else {
            const next = completeOperationIfVisual(result.nextRuntimeState);
            setInteraction(next);
            setApplication((app) => applyInteractionToApplication(app, next));
          }
        } else if (acceptedVisualPresentation) {
          setInteraction((current) => {
            const next = completeNexoraMVPOperationPresentation(current, true);
            setApplication((app) => applyInteractionToApplication(app, next));
            return next;
          });
        }
      } catch {
        const failedMessage: NexoraConversationalMessage = Object.freeze({
          id: `${seed}-nexora`,
          role: "nexora",
          text: "Nexora couldn’t complete that request. Please try again.",
          status: "failed",
        });
        setConversationalMessages((messages) =>
          Object.freeze([...messages, failedMessage]).slice(-20),
        );
      } finally {
        conversationalProcessingRef.current = false;
        setConversationalProcessing(false);
      }
    },
    [
      dataRealityExperience.catalog,
      scenarioSession,
      decisionSession,
      decisionRuntime,
      executionRuntime,
      entranceSession,
      decisionReviewOpen,
      proposedCandidateId,
      activeCsvImport,
      committedCsvImports,
      csvDataObjects,
      selectedDataObjectId,
      applyWorkspacePresentationAction,
      dataWorkspaceId,
      permitProductFixtures,
      writeAdvisorMessages,
    ],
  );

  const onSelectQueueCategory = useCallback(
    (category: ExecutiveQueueCategory | "changes-since-visit") => {
      setInteraction((previous) => {
        const next =
          category === EXECUTIVE_CHANGE_PRODUCTIVITY_CATEGORY
            ? openNexoraMVPExecutiveChangeCollection(previous)
            : openNexoraMVPExecutiveQueueCollection(previous, category);
        setApplication((app) => applyInteractionToApplication(app, next));
        return next;
      });
    },
    [],
  );

  const onBeginDailyPreparation = useCallback(() => {
    setInteraction((previous) => {
      const next = beginNexoraMVPDailyPreparation(previous);
      setApplication((app) => applyInteractionToApplication(app, next));
      return next;
    });
  }, []);

  const onBeginMeetingPreparation = useCallback(() => {
    setInteraction((previous) => {
      const next = beginNexoraMVPMeetingPreparation(previous, {
        kind: "topic",
        label: "Operations",
        keywords: Object.freeze(["capacity", "delivery", "operations", "inventory"]),
        semanticObjectIds: Object.freeze(["obj-capacity", "obj-delivery"]),
      });
      setApplication((app) => applyInteractionToApplication(app, next));
      return next;
    });
  }, []);

  const onExecuteNextBestAction = useCallback(
    (actionId: string) => {
      setInteraction((previous) => {
        const presentation = deriveNexoraMVPStageInteractionPresentation(
          previous,
          undefined,
          { activeManagerWorkspaceId: stageManagerWorkspaceId },
        );
        const nba = presentation.nextBestAction;
        const action =
          nba?.recommendedAction?.id === actionId
            ? nba.recommendedAction
            : nba?.alternativeActions.find((entry) => entry.id === actionId);
        if (action == null) return previous;
        const intent = executeNexoraMVPNextBestAction(action);
        let next = previous;
        if (intent.type === "select-subject") {
          next = selectNexoraMVPInteractionSubject(previous, intent.subjectId);
        } else if (intent.type === "open-collection") {
          next =
            intent.category === EXECUTIVE_CHANGE_PRODUCTIVITY_CATEGORY
              ? openNexoraMVPExecutiveChangeCollection(previous)
              : openNexoraMVPExecutiveQueueCollection(
                  previous,
                  intent.category,
                );
        } else if (intent.type === "acknowledge-changes") {
          next = acknowledgeNexoraMVPExecutiveChanges(previous);
        } else {
          // unavailable — recompute by returning previous (NBA refreshes on next derive)
          return previous;
        }
        setApplication((app) => applyInteractionToApplication(app, next));
        return next;
      });
    },
    [stageManagerWorkspaceId],
  );

  const onSelectBriefOption = useCallback((objectId: string) => {
    setInteraction((previous) => {
      const next = selectNexoraMVPInteractionSubject(previous, objectId);
      setApplication((app) => applyInteractionToApplication(app, next));
      return next;
    });
  }, []);

  const onPresentationStateChange = useCallback(
    (presentationState: NexoraMVPPresentationState) => {
      setInteraction((current) => {
        const next = applyNexoraMVPPresentationStateChange(
          current,
          presentationState,
        );
        const subjects =
          mapNexoraMVPInteractionStateToApplicationSubjects(next);
        setApplication((previous) =>
          Object.freeze({
            ...previous,
            presentationState: next.presentationState,
            workspace: next.workspace,
            environmentIntent: next.environmentIntent,
            selectedSubject: subjects.selectedSubject,
            focusedSubject: subjects.focusedSubject,
            activeSurface: "stage" as const,
          }),
        );
        return next;
      });
    },
    [],
  );

  const applyFlowAction = useCallback(
    (action: NexoraMVPPresentationAvailableAction) => {
      const focusedId =
        interaction.focusedSubject?.id ??
        interaction.selectedSubject?.id ??
        null;
      const request = classifyNexoraMVPFlowDomainAction(action, focusedId);
      if (request == null) return false;

      if (
        flowDomain.pendingActionId != null &&
        flowDomain.pendingActionId !== action.id
      ) {
        setFlowDomain(
          failNexoraMVPFlowPendingAction(
            flowDomain,
            "Another executive action is already pending.",
          ),
        );
        return false;
      }
      const pending = beginNexoraMVPFlowPendingAction(flowDomain, action.id);
      const result = applyNexoraMVPFlowDomainAction(pending, request, {
        decisionRuntime: decisionRuntime.adapter,
        executionRuntime,
        occurredAt: new Date().toISOString(),
        managerWorkspaceId: readLiveExecutiveDataWorkspaceId(),
      });
      if (!result.ok) {
        setFlowDomain(
          failNexoraMVPFlowPendingAction(result.state, result.message),
        );
        return false;
      }
      const managerId = readLiveExecutiveDataWorkspaceId();
      setFlowDomain(
        isRealManagerWorkspaceId(managerId)
          ? containNexoraMVPFlowDomainForManagerWorkspace(result.state, {
              workspaceId: managerId,
              decisions: decisionRuntime.adapter.listDecisions(),
              executions: executionRuntime.listExecutions(),
            })
          : result.state,
      );
      return true;
    },
    [
      interaction.focusedSubject?.id,
      interaction.selectedSubject?.id,
      decisionRuntime,
      executionRuntime,
      flowDomain,
    ],
  );

  const onPresentationAction = useCallback(
    (action: NexoraMVPPresentationAvailableAction) => {
      const domainPlan = planExecutivePresentationAction(action, executiveActionContext);
      if (domainPlan.kind === "rejected") return;
      if (domainPlan.kind === "open-investigation") {
        publishCausalInvestigationUiSelection(domainPlan.workspaceId, domainPlan.deckId, {
          investigationId: domainPlan.investigationId,
          hypothesisId: null,
          canonicalObjectId: domainPlan.canonicalObjectId,
        });
        setStagePresentationView(CAUSAL_INVESTIGATION_VIEW);
        onPresentationStateChange("minimum");
        return;
      }
      if (domainPlan.kind === "open-decision" || domainPlan.kind === "open-scenario") {
        setDomainFocus({
          boundary: `${domainPlan.workspaceId}\0${domainPlan.deckId}`,
          recordId: domainPlan.kind === "open-decision" ? domainPlan.decisionId : domainPlan.scenarioId,
        });
        setStagePresentationView(DECISION_SOLAR_VIEW);
        onPresentationStateChange("minimum");
        return;
      }
      if (!action.available) return;
      let accepted = false;
      if (action.kind === "select-subject" && action.targetSubjectId) {
        onSelectSubject(action.targetSubjectId);
        return;
      }
      if (action.kind === "open-panel" && action.panelKind) {
        const panelMap = {
          decision: "decision-wizard",
          scenario: "scenario-wizard",
          object: "properties",
          data: "data-wizard",
        } as const;
        setFloatingKind(panelMap[action.panelKind]);
        accepted = true;
      }
      if (action.kind === "acknowledge") {
        selectAdvisorTab("Assist");
        accepted = true;
      }
      if (action.kind === "review") {
        accepted = applyFlowAction(action);
      }
      if (accepted) onPresentationStateChange("minimum");
    },
    [applyFlowAction, executiveActionContext, onPresentationStateChange, onSelectSubject, setStagePresentationView],
  );

  const onIntelligenceAction = useCallback(
    (action: NexoraMVPIntelligenceAction) => {
      if (!action.available) return;
      if (action.kind === "select-subject" && action.targetSubjectId) {
        onSelectSubject(action.targetSubjectId);
        return;
      }
      if (action.kind === "change-workspace" && action.workspace) {
        onWorkspaceChange(action.workspace);
        return;
      }
      if (action.kind === "change-presentation" && action.presentationState) {
        onPresentationStateChange(action.presentationState);
        return;
      }
      if (action.kind === "open-panel" && action.panelKind) {
        const panelMap = {
          decision: "decision-wizard",
          scenario: "scenario-wizard",
          object: "properties",
          data: "data-wizard",
        } as const;
        setFloatingKind(panelMap[action.panelKind]);
      }
    },
    [onPresentationStateChange, onSelectSubject, onWorkspaceChange],
  );

  const onNavSelect = useCallback(
    (nav: ExecutiveNavId) => {
      if (nav === "Data") {
        setDetailLaunchReference(null);
      }
      setActiveNav(nav);
      if (nav === "Home") {
        onOverview();
      }
    },
    [onOverview],
  );

  const onOpenInvestigationInRight = useCallback(
    (input: { readonly canonicalId: string; readonly label: string }) => {
      const catalogIds = stageCatalogKey.length === 0 ? [] : stageCatalogKey.split("\0");
      setPackageTabSession((session) =>
        openSceneOrgRightPackageTab(session, {
          package: "investigation",
          canonicalId: input.canonicalId,
          label: input.label,
          ownerWorkspaceId: dataWorkspaceId,
          ownerDemoProfileId: storedDemoProfile,
          ownerDeckId: activeDeckId,
          catalogBound: catalogIds.includes(input.canonicalId),
        }),
      );
      setRightPanelChrome((chrome) =>
        chrome.collapsed
          ? updateSceneOrgRightPanelChrome(chrome, { kind: "TOGGLE_COLLAPSE" })
          : chrome,
      );
    },
    [dataWorkspaceId, stageCatalogKey, storedDemoProfile, activeDeckId],
  );

  const onExplorerClose = useCallback(() => {
    setActiveNav("Home");
  }, []);

  const onCsvImportCommitted = useCallback((committed: CsvCommittedImport) => {
    setActiveCsvImport(committed);
    setActiveLiveObservation(null);
    setSourceAdvisorContext(null);
    selectAdvisorTab("Assist");
  }, []);

  const onLiveObservationActivated = useCallback((observation: NexoraLiveCommittedObservation) => {
    setActiveLiveObservation(observation);
    setActiveCsvImport(null);
    setSourceAdvisorContext(null);
    selectAdvisorTab("Assist");
  }, []);

  const onViewSourceOnStage = useCallback((stageObjectId: string) => {
    onSelectSubject(stageObjectId);
    setActiveNav("Home");
  }, [onSelectSubject]);

  const onShowDataObjectOnStage = useCallback((dataObjectId: string) => {
    setStagedDataObjectIds((current) =>
      current.includes(dataObjectId)
        ? current
        : Object.freeze([...current, dataObjectId]),
    );
    setSelectedDataObjectId(dataObjectId);
    setActiveNav("Home");
  }, []);

  const onSelectStageDataObject = useCallback((dataObjectId: string) => {
    setSelectedDataObjectId(dataObjectId);
    const participant = dataObjectStage.participants.find((entry) => entry.dataObject.id === dataObjectId)?.dataObject;
    if (!participant) return;
    const focusId = stageParticipantFocusId(participant);
    setInteraction((current) => {
      const next = focusSuppliedInteractionSubject(current, {
        id: focusId,
        kind: "object",
        label: participant.label,
      });
      setApplication((app) => applyInteractionToApplication(app, next));
      return next;
    });
    setManagerObjectSession((session) => activateManagerObjectFromClick(session, focusId));
    selectAdvisorTab("Insight");
  }, [dataObjectStage.participants, selectAdvisorTab]);

  const onRemoveDataObjectFromStage = useCallback((dataObjectId: string) => {
    const participant = dataObjectStage.participants.find((entry) => entry.dataObject.id === dataObjectId)?.dataObject;
    const focusId = participant ? stageParticipantFocusId(participant) : dataObjectId;
    if (dataObjectId.startsWith("org:") && managerDecksEligible && activeDeckId != null) {
      removeCanonicalObjectFromDeck({
        workspaceId: dataWorkspaceId,
        canonicalObjectId: dataObjectId,
        deckId: activeDeckId,
      });
    }
    setStagedDataObjectIds((current) => Object.freeze(current.filter((id) => id !== dataObjectId)));
    setSelectedDataObjectId((current) => current === dataObjectId ? null : current);
    setInteraction((current) => {
      if (current.focusedSubject?.id !== focusId) return current;
      const next = resetNexoraMVPObjectInteractionOverview(current);
      setApplication((app) => applyInteractionToApplication(app, next));
      return next;
    });
    setManagerObjectSession((session) => session.activeObjectId === focusId
      ? activateManagerObjectFromClick(session, null)
      : session);
  }, [activeDeckId, dataObjectStage.participants, dataRealityExperience.catalog, dataWorkspaceId, managerDecksEligible]);

  const onCsvSourceRemoved = useCallback((sourceContextId: string) => {
    const dataObjectId = deriveNexoraDecisionTheatreDataObjectId(dataWorkspaceId, sourceContextId);
    setStagedDataObjectIds((current) => Object.freeze(current.filter((id) => id !== dataObjectId)));
    setSelectedDataObjectId((current) => current === dataObjectId ? null : current);
    setActiveCsvImport((current) => current?.sourceContextId === sourceContextId ? null : current);
    setInteraction((current) => current.focusedSubject?.id === sourceContextId
      ? resetNexoraMVPObjectInteractionOverview(current)
      : current);
    setCsvRemovalReviewSourceId((current) => current === sourceContextId ? null : current);
    setDataRailSelectedSourceId((current) => current === sourceContextId ? null : current);
    if (managerObjectSessionRef.current.ncaConversationState?.activeTopic?.id === csvSemanticClarificationTopicId(sourceContextId)) {
      csvSemanticResolverRef.current = null;
    }
    const ended = endNcaCsvSemanticClarification(managerObjectSessionRef.current, sourceContextId);
    const nextSession = ended.activeObjectId === sourceContextId
      ? activateManagerObjectFromClick(ended, null)
      : ended;
    managerObjectSessionRef.current = nextSession;
    setManagerObjectSession(nextSession);
  }, [dataRealityExperience.catalog, dataWorkspaceId]);

  useEffect(() => {
    setInteraction((current) => {
      const id = current.focusedSubject?.id;
      if (!id || id === "executive-overview") return current;
      let next = current;
      if (id.startsWith("org:")) {
        const object = getCanonicalObject(dataWorkspaceId, id);
        if (object?.lifecycleStatus !== "ACTIVE") next = resetNexoraMVPObjectInteractionOverview(current);
      } else if (id.startsWith("csv:") && !committedCsvImports.some((item) => item.sourceContextId === id)) {
        next = resetNexoraMVPObjectInteractionOverview(current);
      }
      if (next !== current) {
        setApplication((app) => applyInteractionToApplication(app, next));
      }
      return next;
    });
    setManagerObjectSession((session) => {
      const id = session.activeObjectId;
      if (!id) return session;
      if (id.startsWith("org:")) {
        const object = getCanonicalObject(dataWorkspaceId, id);
        if (object?.lifecycleStatus === "ACTIVE") return session;
        return activateManagerObjectFromClick(session, null);
      }
      if (id.startsWith("csv:") && !committedCsvImports.some((item) => item.sourceContextId === id)) {
        return activateManagerObjectFromClick(session, null);
      }
      return session;
    });
  }, [canonicalObjectRevisionValue, committedCsvImports, dataRealityExperience.catalog, dataWorkspaceId]);

  const onSourceAdvisorContext = useCallback((context: ExecutiveSourceAdvisorContext) => {
    setSourceAdvisorContext(context);
    selectAdvisorTab("Assist");
    setActiveNav("Home");
    const sourceId = context.contextKind === "selected-source" ? context.sourceIds[0] ?? null : null;
    if (!sourceId) return;
    const reference: NexoraRuntimeSubjectReference = Object.freeze({
      workspaceId: context.workspaceId,
      deckId: sceneDeckContextRef.current.activeDeckId,
      kind: "data-source",
      canonicalObjectId: null,
      sourceId,
      label: context.title,
      intent: "explain",
    });
    latestAskedSubjectRef.current = reference;
    void onSubmitConversationalUtterance(`Explain ${context.title}.`, reference);
  }, [onSubmitConversationalUtterance]);

  const onCsvSemanticClarificationRequest = useCallback((
    need: CsvSemanticClarification,
    resolve: (utterance: string) => CsvSemanticClarificationResult,
  ) => {
    csvSemanticResolverRef.current = resolve;
    const nextSession = beginNcaCsvSemanticClarification(managerObjectSessionRef.current, need);
    managerObjectSessionRef.current = nextSession;
    setManagerObjectSession(nextSession);
    setConversationalMessages((messages) => {
      const last = messages[messages.length - 1];
      if (last?.role === "nexora" && last.text === need.question && last.status === "confirmation-required") {
        return messages;
      }
      conversationalMessageSeqRef.current += 1;
      return Object.freeze([...messages, Object.freeze({
        id: `data-ux3-${conversationalMessageSeqRef.current}-nexora`,
        role: "nexora" as const,
        text: need.question,
        status: "confirmation-required" as const,
      })]).slice(-20);
    });
    selectAdvisorTab("Assist");
  }, []);

  const onCsvSemanticClarificationCancel = useCallback((sourceContextId: string) => {
    if (managerObjectSessionRef.current.ncaConversationState?.activeTopic?.id === csvSemanticClarificationTopicId(sourceContextId)) {
      csvSemanticResolverRef.current = null;
    }
    const nextSession = endNcaCsvSemanticClarification(managerObjectSessionRef.current, sourceContextId);
    managerObjectSessionRef.current = nextSession;
    setManagerObjectSession(nextSession);
  }, []);

  const onProactiveInvestigate = useCallback((brief: NexoraProactiveAdvisorBrief) => {
    setSourceAdvisorContext(brief.advisorContext);
    selectAdvisorTab("Assist");
  }, []);

  const onFloatingClose = useCallback(() => {
    setFloatingKind(null);
  }, []);

  const onSelectTimelinePack = useCallback(
    (packId: string) => {
      setSelectedPackId(packId);
      const item = managerHistory.timeline.find((entry) => entry.projectionKey === packId);
      const subjectId = item ? historicalPresentationNavigationSubject(item) : null;
      if (subjectId) onSelectSubject(subjectId);
    },
    [managerHistory.timeline, onSelectSubject],
  );

  const onSelectJournalEntry = useCallback(
    (entryId: string, subjectId: string) => {
      setSelectedJournalId(entryId);
      const item = managerHistory.activity.find((entry) => entry.projectionKey === entryId);
      const canonicalSubjectId = item
        ? historicalPresentationNavigationSubject(item)
        : subjectId.startsWith("obj-")
          ? subjectId
          : null;
      if (canonicalSubjectId) onSelectSubject(canonicalSubjectId);
    },
    [managerHistory.activity, onSelectSubject],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (floatingKind != null) {
        setFloatingKind(null);
        return;
      }
      // STAGE-2D:4 / STAGE-PROD:1/6 — Escape clears focus + collection/prep → Overview.
      if (explorerKind != null) {
        setActiveNav("Home");
        return;
      }
      if (
        interaction.mode !== "overview" ||
        interaction.collectionContext != null ||
        interaction.preparationContext != null
      ) {
        onOverview();
        return;
      }
    };
    globalThis.addEventListener("keydown", onKeyDown);
    return () => globalThis.removeEventListener("keydown", onKeyDown);
  }, [
    explorerKind,
    floatingKind,
    interaction.mode,
    interaction.collectionContext,
    interaction.preparationContext,
    onOverview,
  ]);

  const dataDetailContent = (
    <NexoraExecutiveDataExplorer
      workspaceId={dataWorkspaceId}
      deckId={activeDeckId}
      activeImport={activeCsvImport}
      activeLiveObservation={activeLiveObservation}
      onImportCommitted={onCsvImportCommitted}
      onLiveObservationActivated={onLiveObservationActivated}
      onViewOnStage={onViewSourceOnStage}
      onShowDataObjectOnStage={onShowDataObjectOnStage}
      onAdvisorContext={onSourceAdvisorContext}
      onDataObjectSelection={setSelectedDataObjectId}
      selectedDataObjectId={selectedDataObjectId}
      onSemanticClarificationRequest={onCsvSemanticClarificationRequest}
      onSemanticClarificationCancel={onCsvSemanticClarificationCancel}
      awaitingClarificationFieldId={
        managerObjectSession.ncaConversationState?.pendingQuestion?.purpose === NCA_CSV_SEMANTIC_PURPOSE
          && managerObjectSession.ncaConversationState.pendingQuestion.valid
          ? managerObjectSession.ncaConversationState.pendingQuestion.relatedSubjectId
          : null
      }
      onSourceRemoved={onCsvSourceRemoved}
      onDismissRemovalReview={() => setCsvRemovalReviewSourceId(null)}
      removalReviewSourceId={csvRemovalReviewSourceId}
      selectedSourceId={dataRailSelectedSourceId}
      onSelectSource={(sourceId) => {
        setDataRailSelectedSourceId(sourceId);
        if (sourceId) setDetailLaunchReference(null);
      }}
    />
  );

  const managementExplorerKind = detailWorkspaceOpen ? null : explorerKind;
  const activeDeckName = deckRegistry.workspaces[dataWorkspaceId]?.decks.find((entry) => entry.deckId === activeDeckId)?.name;
  const explorerContent =
    explorerKind === "journal" ? (
      <NexoraFlowJournalExplorer
        entries={activityEntries}
        selectedId={selectedJournalId}
        onSelect={onSelectJournalEntry}
        emptyLabel={
          managerHistory.chronological.length === 0 &&
          managerHistory.unplaced.length === 0 &&
          managerHistory.outsidePeriodCount > 0
            ? "No supported history in this period"
            : "No supported history yet"
        }
        historySubjectId={canonicalHistorySubjectId}
        historySource="canonical-projection"
      />
    ) : explorerKind === "objects" && managerDecksEligible && activeDeckId != null ? (
      <NexoraOrganizationalObjectControls
        workspaceId={dataWorkspaceId}
        deckId={activeDeckId}
        deckName={activeDeckName}
        committedDatasets={stageCommittedDatasets}
        hosted={deploymentMode === "hosted" && isCustomerHostedWorkspaceId(dataWorkspaceId)}
        onInspect={(canonicalObjectId) => {
          setSelectedDataObjectId(canonicalObjectId);
          selectManagementSubject("OBJECT", canonicalObjectId);
        }}
        kpiFocus={objectKpiFocus}
        onAdvisorSelection={setObjectAdvisorSelection}
      />
    ) : explorerKind === "objects" ? (
      <div data-testid="nexora-explorer-content" style={{ padding: "0.85rem" }}>
        <ExecutiveEmptyState
          title="Object Explorer"
          body="Organizational objects belong to a Company or Project workspace."
          actionHint="Open that workspace, then choose Objects."
          testId="nexora-org-workspace-required"
        />
      </div>
    ) : (
      <div
        data-testid="nexora-explorer-content"
        style={{ padding: "0.85rem" }}
      >
        <ExecutiveEmptyState
          title={
            explorerKind
              ? explorerTitle(explorerKind)
              : "Explorer"
          }
          body="Explorer content mounts in this drawer. Left navigation switches mode without creating separate permanent sidebars."
          actionHint="Select a destination from Left Nav"
          testId="nexora-explorer-empty"
        />
      </div>
    );

  const floatingTitle =
    floatingKind === "scenario-wizard"
      ? "Scenario Comparison"
      : floatingKind === "decision-wizard"
        ? "Decision Review"
        : floatingKind === "properties"
          ? "Execution Details"
          : "Executive Overlay";

  const commitHostedOrLocalSceneMutation = useCallback((
    mutation: SceneOrgSavedSceneCollectionMutation,
  ): SceneOrgSavedSceneMutationResult | Promise<SceneOrgSavedSceneMutationResult> => {
    const managerWorkspaceId = readLiveExecutiveDataWorkspaceId();
    const accept = (result: SceneOrgSavedSceneMutationResult) => {
      setSavedSceneMutation(result);
      if (result.status === "renamed" || result.status === "deleted") {
        savedScenesRef.current = result.scenes;
        setSavedScenes(result.scenes);
        if (result.status === "deleted" && activeSavedSceneId === mutation.sceneId) {
          setActiveSavedSceneId(null);
        }
      }
      return result;
    };
    if (!(deploymentMode === "hosted" && isCustomerHostedWorkspaceId(managerWorkspaceId))) {
      return coordinateWorkspaceMutation({ workspaceId: managerWorkspaceId }, () => applySceneOrgSavedSceneCollectionMutation({
        scenes: savedScenesRef.current,
        mutation,
        managerWorkspaceId,
        ownerDeckId: sceneDeckContextRef.current.managerDecksEligible
          ? sceneDeckContextRef.current.activeDeckId
          : null,
      })).then((result) => {
        if (result.status === "revision-conflict") setSavedSceneConflict(SAVED_SCENE_STALE_MESSAGE);
        else if (result.status === "renamed" || result.status === "deleted") setSavedSceneConflict(null);
        return accept(result);
      });
    }
    const captured: { scenes: readonly SceneOrgSavedScene[] | null } = { scenes: null };
    const probed = applySceneOrgSavedSceneCollectionMutation({
      scenes: savedScenesRef.current,
      mutation,
      managerWorkspaceId,
      ownerDeckId: sceneDeckContextRef.current.managerDecksEligible
        ? sceneDeckContextRef.current.activeDeckId
        : null,
      persist: (next) => {
        captured.scenes = next;
        return { persisted: false, reason: "write-failed" };
      },
    });
    if (probed.status !== "persistence-failed" || captured.scenes == null) return accept(probed);
    const nextScenes = captured.scenes;
    return saveHostedOperations(managerWorkspaceId, {
      scenes: nextScenes.filter((scene) => scene.managerWorkspaceId === managerWorkspaceId),
    }).then(() => {
      setHostedOperationalPhase("ready");
      return accept({
        ...probed,
        status: mutation.kind === "rename" ? "renamed" : "deleted",
        scenes: nextScenes,
      });
    }).catch(() => {
      setHostedOperationalPhase("error");
      return accept({
        ...probed,
        status: "persistence-failed",
        scenes: savedScenesRef.current,
      });
    });
  }, [activeSavedSceneId, deploymentMode]);
  const hostedDecisionIds = decisionRuntime.adapter.listDecisions()
    .filter((record) => record.workspaceId === dataWorkspaceId)
    .map((record) => record.decisionId)
    .join(",");
  const hostedExecutionIds = executionRuntime.listExecutions()
    .filter((record) => record.workspaceId === dataWorkspaceId)
    .map((record) => record.executionId)
    .join(",");
  const activeSavedScene = managerSavedScenes.find((scene) => scene.sceneId === activeSavedSceneId) ?? null;
  const currentSceneLayoutKey = activeSavedScene
    ? savedSceneCurrentLayoutKey({
      savedObjectIds: (activeSavedScene.spatialState?.objects ?? []).map((object) => object.canonicalObjectId),
      positions: Object.fromEntries(dataObjectStage.participants.map((participant) => [
        participant.dataObject.id,
        {
          x: participant.presentation.targetPosition[0],
          y: participant.presentation.targetPosition[1],
        },
      ])),
      stageView,
    })
    : savedSceneSpatialLayoutKey(
      Object.fromEntries(dataObjectStage.participants.map((participant) => [
        participant.dataObject.id,
        {
          x: participant.presentation.targetPosition[0],
          y: participant.presentation.targetPosition[1],
        },
      ])),
      stageView,
    );
  const spatialContextMatches =
    sceneSpatialSession.workspaceId === dataWorkspaceId
    && sceneSpatialSession.deckId === spatialContextDeckId
    && (sceneSpatialSession.demoProfileId ?? null) === spatialContextDemo;
  const sceneModified = scenePresentationIsModified({
    savedLayoutKey: activeSavedScene ? savedSceneRecordLayoutKey(activeSavedScene) : null,
    currentLayoutKey: currentSceneLayoutKey,
    unsavedManualArrangement: activeSavedScene == null
      && spatialContextMatches
      && sceneSpatialSession.manualIds.length > 0,
  });
  const hostedDefaultSceneId = managerSavedScenes.find((scene) => scene.kind === "DEFAULT_MANAGER")?.sceneId ?? "none";
  useEffect(() => {
    if (!sceneModified) return;
    const onLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [sceneModified]);
  useEffect(() => {
    if (savedSceneHydration.status === "pending") return;
    if (managerDecksEligible && (!csvHydrated || deckStageCatalogMode === "loading")) return;
    const contextKey = `${dataWorkspaceId}|${managerDecksEligible ? activeDeckId ?? "" : ""}`;
    if (defaultRestoreContextRef.current === contextKey) return;
    const explicitSceneRequested = explicitSceneRequestRef.current;
    defaultRestoreContextRef.current = contextKey;
    explicitSceneRequestRef.current = false;
    const preferred = selectAutomaticDefaultScene(managerSavedScenes, explicitSceneRequested);
    if (!preferred) return;
    void applyWorkspacePresentationAction({
      action: "OPEN_SCENE",
      sceneName: preferred.name,
      sceneId: preferred.sceneId,
      useCurrentReferent: false,
    }, null);
  }, [
    activeDeckId,
    applyWorkspacePresentationAction,
    csvHydrated,
    dataWorkspaceId,
    deckStageCatalogMode,
    managerDecksEligible,
    managerSavedScenes,
    savedSceneHydration.status,
  ]);
  const guardSceneLeave = (
    title: string,
    commit: () => void,
    afterSave: "continue" | "stay" = "continue",
  ) => {
    if (!sceneModified) {
      commit();
      return;
    }
    setLeavePrompt({ title, afterSave, commit });
  };
  const saveActiveScene = async (): Promise<SavedScenePersistenceResult> => {
    if (!activeSavedScene) {
      return { persisted: false, reason: "Name the scene before saving." };
    }
    if (workspaceMutationsBlocked(dataWorkspaceId)) {
      return { persisted: false, reason: "This workspace is not accepting changes, so the scene was not saved." };
    }
    sceneSaveOutcomeRef.current = null;
    try {
      await applyWorkspacePresentationAction({
        action: "SAVE_SCENE",
        sceneName: activeSavedScene.name,
        sceneId: activeSavedScene.sceneId,
        useCurrentReferent: true,
      }, null);
    } catch {
      return { persisted: false, reason: "The scene could not be saved. Your layout is unchanged. Try again." };
    }
    const result = sceneSaveOutcomeRef.current ?? {
      persisted: false as const,
      reason: "The scene could not be saved. Your layout is unchanged. Try again.",
    };
    if (result.persisted) setSceneSavedNotice(true);
    return result;
  };
  const goalsDestinationOpen =
    sidebarFocus === "goals" && application.workspace === "overview" && activeNav === "Home"
    && managerDecksEligible && activeDeckId != null && !stagePresentationActive;
  const advisorNavigation =
    goalsDestinationOpen
      ? "goals" as const
      : activeNav === "Data"
        ? "data" as const
        : activeNav === "Objects"
          ? "objects" as const
          : activeNav === "Journal"
            ? "timeline" as const
            : "home" as const;
  const advisorObjectId = advisorNavigation === "objects"
    ? objectAdvisorSelection
    : selectedDataObjectId
      ?? (selectedObject?.kind === "object" ? selectedObject.id : null);
  const advisorObjectRecord = advisorObjectId
    ? getCanonicalObject(dataWorkspaceId, advisorObjectId)
    : null;
  const advisorSourceId = selectedDataObjectSourceId
    ?? (advisorNavigation === "data" ? dataRailSelectedSourceId : null);
  const advisorCommittedSource = advisorSourceId
    ? committedCsvImports.find((entry) =>
      entry.sourceContextId === advisorSourceId && entry.workspaceId === dataWorkspaceId)
    : null;
  const advisorFocusId = activeDomainFocus?.recordId ?? null;
  const advisorGoals = activeDeckId ? listDecisionGoals(dataWorkspaceId, activeDeckId) : [];
  const activeManagementSubject = deriveExecutiveManagementSubject({
    workspaceId: dataWorkspaceId,
    deckId: activeDeckId,
    explicit: managementSubjectSession.boundary === managementSubjectBoundary ? managementSubjectSession.explicit : null,
    selectedProblemId: application.workspace === "problem" ? problemAdvisorContext?.selected?.id ?? null : null,
    selectedGoalId: advisorGoals.find((goal) => goal.goalId === advisorFocusId)?.goalId ?? null,
    selectedScenarioId: activeDeckId ? listDecisionScenarios(dataWorkspaceId, activeDeckId).find((record) => record.scenarioId === advisorFocusId)?.scenarioId ?? null : null,
    selectedDecisionId: activeDeckId ? listManagerDecisions(dataWorkspaceId, activeDeckId).find((record) => record.decisionId === advisorFocusId)?.decisionId ?? null : null,
    selectedExecutionPlanId: activeDeckId ? listExecutionPlans(dataWorkspaceId, activeDeckId).find((record) => record.planId === advisorFocusId)?.planId ?? null : null,
    selectedObjectId: selectedDataObjectId,
    selectedKpi: selectedOverviewKpi ? { kpiId: selectedOverviewKpi.kpiId, canonicalObjectId: selectedOverviewKpi.canonicalObjectId } : null,
  });
  const inspectedManagementSubject = inspectedManagementRecord?.boundary === managementSubjectBoundary
    ? resolveExecutiveManagementSubject({
      workspaceId: dataWorkspaceId,
      deckId: activeDeckId,
      entityType: inspectedManagementRecord.entityType,
      canonicalId: inspectedManagementRecord.canonicalId,
    })
    : null;
  const panelManagementSubject = inspectedManagementSubject ?? activeManagementSubject;
  managementSubjectRef.current = panelManagementSubject;
  const contextualWorkflow = projectContextualWorkflow({
    workspaceId: dataWorkspaceId,
    deckId: activeDeckId,
    subject: activeManagementSubject,
  });
  const selectManagementSubject = (entityType: ManagementEntityType, canonicalId: string, recordHistory = true) => {
    if (!activeDeckId) return;
    const resolved = resolveExecutiveManagementSubject({
      workspaceId: dataWorkspaceId,
      deckId: activeDeckId,
      entityType,
      canonicalId,
    });
    if (!resolved) return;
    setManagementSubjectSession((current) => {
      const sameBoundary = current.boundary === managementSubjectBoundary;
      const previous = sameBoundary ? current.explicit : null;
      const history = recordHistory && previous && (previous.entityType !== entityType || previous.canonicalId !== canonicalId)
        ? [...(sameBoundary ? current.history : []), previous].slice(-12)
        : (sameBoundary ? current.history : []);
      return { boundary: managementSubjectBoundary, explicit: { entityType, canonicalId }, history };
    });
    if (entityType === "GOAL" || entityType === "SCENARIO" || entityType === "DECISION" || entityType === "EXECUTION_PLAN") {
      setDomainFocus({ boundary: `${dataWorkspaceId}\0${activeDeckId}`, recordId: canonicalId });
    }
    if (entityType === "OBJECT") setSelectedDataObjectId(canonicalId);
    setInspectedManagementRecord(null);
    selectAdvisorTab("Insight");
  };
  const advisorGoal = advisorGoals.find((goal) => goal.goalId === (activeManagementSubject?.entityType === "GOAL" ? activeManagementSubject.canonicalId : advisorFocusId)) ?? null;
  const advisorScenario = activeDeckId
    ? listDecisionScenarios(dataWorkspaceId, activeDeckId).find((record) => record.scenarioId === (activeManagementSubject?.entityType === "SCENARIO" ? activeManagementSubject.canonicalId : advisorFocusId)) ?? null
    : null;
  const advisorDecision = activeDeckId
    ? listManagerDecisions(dataWorkspaceId, activeDeckId).find((record) => record.decisionId === (activeManagementSubject?.entityType === "DECISION" ? activeManagementSubject.canonicalId : advisorFocusId)) ?? null
    : null;
  const advisorPlan = activeDeckId
    ? listExecutionPlans(dataWorkspaceId, activeDeckId).find((record) => record.planId === (activeManagementSubject?.entityType === "EXECUTION_PLAN" ? activeManagementSubject.canonicalId : advisorFocusId)) ?? null
    : null;
  const advisorManagementSurface: AdvisorManagementSurface = {
    kind: application.workspace,
    workspaceId: dataWorkspaceId,
    deckId: activeDeckId,
    deckName: activeDeckName ?? null,
    navigation: advisorNavigation,
    object: advisorObjectRecord
      ? {
          id: advisorObjectRecord.canonicalObjectId,
          name: advisorObjectRecord.displayName,
          objectType: advisorObjectRecord.objectType,
          responsibility: advisorObjectRecord.responsibility,
          deckIds: advisorObjectRecord.deckIds,
          lifecycleStatus: advisorObjectRecord.lifecycleStatus,
        }
      : null,
    dataSource: advisorCommittedSource
      ? {
          sourceId: advisorCommittedSource.sourceContextId,
          fileName: advisorCommittedSource.prepared.fileName,
          workspaceId: advisorCommittedSource.workspaceId,
        }
      : null,
    goal: advisorGoal
      ? {
          id: advisorGoal.goalId,
          name: advisorGoal.name,
          description: advisorGoal.description,
          status: advisorGoal.lifecycleStatus,
          deckId: advisorGoal.deckId,
        }
      : null,
    goalsOnDeck: advisorGoals
      .filter((goal) => goal.lifecycleStatus === "ACTIVE")
      .map((goal) => ({ id: goal.goalId, name: goal.name, deckId: goal.deckId })),
    scopeWorkspaceId: problemAdvisorContext?.workspaceId ?? null,
    scopeDeckId: problemAdvisorContext?.deckId ?? null,
    pending: problemAdvisorContext?.pending ?? 0,
    active: problemAdvisorContext?.active ?? 0,
    history: problemAdvisorContext?.history ?? 0,
    selected: problemAdvisorContext?.selected ?? null,
    scenario: advisorScenario
      ? {
          id: advisorScenario.scenarioId,
          name: advisorScenario.name,
          status: advisorScenario.lifecycleStatus,
          deckId: advisorScenario.deckId,
          description: advisorScenario.description,
        }
      : null,
    decision: advisorDecision
      ? {
          id: advisorDecision.decisionId,
          name: advisorDecision.name,
          status: advisorDecision.lifecycleStatus,
          deckId: advisorDecision.deckId,
        }
      : null,
    plan: advisorPlan
      ? {
          id: advisorPlan.planId,
          name: advisorPlan.name,
          status: advisorPlan.lifecycleStatus,
          deckId: advisorPlan.deckId,
          description: advisorPlan.description,
        }
      : null,
    objectBrief: advisorObjectRecord && advisorObjectRecord.lifecycleStatus === "ACTIVE" && activeDeckId && advisorObjectRecord.deckIds.includes(activeDeckId)
      ? readAdvisorObjectBrief({
          workspaceId: dataWorkspaceId,
          deckId: activeDeckId,
          object: {
            id: advisorObjectRecord.canonicalObjectId,
            name: advisorObjectRecord.displayName,
            objectType: advisorObjectRecord.objectType,
            responsibility: advisorObjectRecord.responsibility,
            deckIds: advisorObjectRecord.deckIds,
            lifecycleStatus: advisorObjectRecord.lifecycleStatus,
          },
          sources: committedCsvImports
            .filter((entry) => entry.workspaceId === dataWorkspaceId)
            .map((entry) => ({ sourceId: entry.sourceContextId, fileName: entry.prepared.fileName })),
        })
      : null,
    goalBrief: advisorGoal && activeDeckId && application.workspace !== "problem"
      ? readAdvisorGoalBrief({
          workspaceId: dataWorkspaceId,
          deckId: activeDeckId,
          goalId: advisorGoal.goalId,
          sources: committedCsvImports
            .filter((entry) => entry.workspaceId === dataWorkspaceId)
            .map((entry) => ({ sourceId: entry.sourceContextId, fileName: entry.prepared.fileName })),
        })
      : null,
    sourceProfile: advisorCommittedSource
      ? {
          recordCount: advisorCommittedSource.prepared.parse.records.length,
          confirmed: advisorCommittedSource.prepared.mapping.mappings
            .filter((entry) => entry.confirmed && entry.targetLabel)
            .map((entry) => entry.targetLabel as string),
          unconfirmed: advisorCommittedSource.prepared.mapping.mappings
            .filter((entry) => !entry.confirmed && !entry.ignored)
            .map((entry) => entry.sourceColumn),
        }
      : null,
    problemLinks: application.workspace === "problem" && problemAdvisorContext?.selected && activeDeckId
      ? readAdvisorProblemLinks(dataWorkspaceId, activeDeckId, problemAdvisorContext.selected.id)
      : null,
  };
  const advisorResolvedSubject = projectAdvisorManagementSubject(advisorManagementSurface);
  advisorVisibleSubjectRef.current = advisorResolvedSubject
    ? {
      id: advisorResolvedSubject.subjectId,
      title: advisorResolvedSubject.title,
      canonicalObjectId: advisorResolvedSubject.subjectId.startsWith("object:")
        ? advisorResolvedSubject.subjectId.slice("object:".length)
        : null,
    }
    : null;
  return (
    <div
      data-testid="nexora-executive-shell"
      data-hosted-operational-phase={hostedOperationalPhase}
      data-hosted-decision-ids={hostedDecisionIds || "none"}
      data-hosted-execution-ids={hostedExecutionIds || "none"}
      data-hosted-default-scene-id={hostedDefaultSceneId}
      data-hosted-decision-revision={String(decisionRevision)}
      data-hosted-execution-revision={String(executionRevision)}
      data-csv-hydrated={csvHydrated ? "true" : "false"}
      data-csv-durability={csvDurability}
      data-data-rail-open={detailWorkspaceOpen ? "true" : "false"}
      data-detail-workspace-open={detailWorkspaceOpen ? "true" : "false"}
      data-right-panel-collapsed={rightPanelChrome.collapsed ? "true" : "false"}
      data-nmi-panel-open={nmiPanelOpen ? "true" : "false"}
      data-saved-scene-count={String(managerSavedScenes.length)}
      data-saved-scene-ids={
        managerSavedScenes.map((scene) => scene.sceneId).join(",") || "none"
      }
      data-saved-scene-names={
        managerSavedScenes.map((scene) => scene.name).join("|") || "none"
      }
      data-saved-scene-references={
        managerSavedScenes
          .map((scene) => scene.canonicalReferences[0]?.canonicalId ?? "none")
          .join(",") || "none"
      }
      data-stage-view={stageView}
      data-organizational-object-ids={deckOrganizationalObjects.map((object) => object.canonicalObjectId).join(",") || "none"}
      data-organizational-object-names={deckOrganizationalObjects.map((object) => object.displayName).join("|") || "none"}
      data-topology-candidates={topologyAnalysis?.candidates.map((candidate) => `${candidate.hierarchy ? "HIERARCHY" : candidate.topologyType}:${candidate.structuralStatus}`).join(",") || "none"}
      data-topology-bus={topologyAnalysis?.busStatus ?? "none"}
      data-topology-selected={selectedTopology ?? "none"}
      data-topology-revalidation={topologyRevalidation}
      data-topology-manual-ids={
        sceneSpatialSession.workspaceId === dataWorkspaceId && sceneSpatialSession.deckId === spatialContextDeckId
          ? sceneSpatialSession.manualIds.join(",") || "none"
          : "none"
      }
      data-topology-relationships={topologyAnalysis?.inputRelationshipIds.join(",") || "none"}
      data-graph-authority={deckRelationshipGraph?.authorityStatus ?? relationshipAuthorityStatus}
      data-graph-edge-ids={deckRelationshipGraph?.relationships.map((relationship) => relationship.relationshipId).join(",") || "none"}
      data-graph-edge-types={deckRelationshipGraph?.relationships.map((relationship) => relationship.relationshipType).join(",") || "none"}
      data-graph-edge-directions={deckRelationshipGraph?.relationships.map((relationship) => relationship.direction).join(",") || "none"}
      data-solar-semantic={solarLayout?.semanticLevel ?? "none"}
      data-solar-center-kind={solarLayout?.center.kind ?? "none"}
      data-solar-ring-count={solarLayout ? String(solarLayout.rings.length) : "0"}
      data-decision-node-ids={decisionSolar.nodes.map((node) => node.id).join(",") || "none"}
      data-decision-node-kinds={decisionSolar.nodes.map((node) => node.kind).join(",") || "none"}
      data-decision-edge-types={decisionSolar.edges.map((edge) => edge.relationshipType).join(",") || "none"}
      data-decision-missing={String(decisionSolar.missingReferences.length)}
      data-impact-status={stageView === DECISION_SOLAR_VIEW ? impactAnalysis?.status ?? "idle" : "idle"}
      data-impact-direct={stageView === DECISION_SOLAR_VIEW && impactAnalysis?.status === "ready" ? impactAnalysis.preview.directTargets.map((item) => item.objectId).join(",") || "none" : "none"}
      data-impact-connected={stageView === DECISION_SOLAR_VIEW && impactAnalysis?.status === "ready" ? impactAnalysis.preview.connectedObjects.map((item) => item.objectId).join(",") || "none" : "none"}
      data-impact-truncated={stageView === DECISION_SOLAR_VIEW && impactAnalysis?.status === "ready" ? String(impactAnalysis.preview.truncated) : "false"}
      data-impact-fingerprint={stageView === DECISION_SOLAR_VIEW && impactAnalysis?.status === "ready" ? impactAnalysis.preview.fingerprint : "none"}
      data-saved-scene-views={
        managerSavedScenes.map((scene) => scene.layout.presentationDepth).join(",") ||
        "none"
      }
      data-saved-scene-stage-views={
        managerSavedScenes.map((scene) => scene.stageView ?? "stage").join(",") || "none"
      }
      data-saved-scene-layouts={
        managerSavedScenes
          .map(
            (scene) =>
              `${scene.layout.rightRegion}/${scene.layout.detailWorkspace}`,
          )
          .join(",") || "none"
      }
      data-active-saved-scene={activeSavedSceneId ?? "none"}
      data-saved-scene-durability-classification={
        SCENE_ORG_SAVED_SCENE_DURABILITY_BOUNDARY.classification
      }
      data-saved-scene-durability-target={
        SCENE_ORG_SAVED_SCENE_DURABILITY_BOUNDARY.target
      }
      data-saved-scene-durability-scope={
        SCENE_ORG_SAVED_SCENE_DURABILITY_BOUNDARY.scope
      }
      data-saved-scene-schema-version={String(
        SCENE_ORG_SAVED_SCENE_DURABILITY_VERSION,
      )}
      data-saved-scene-hydration-status={savedSceneHydration.status}
      data-saved-scene-rejected-records={String(
        savedSceneHydration.rejectedRecords,
      )}
      data-saved-scene-restoration-status={
        savedSceneRestoration?.status ?? "none"
      }
      data-saved-scene-requested-subject={
        savedSceneRestoration?.requestedCanonicalId ?? "none"
      }
      data-saved-scene-restored-subject={
        savedSceneRestoration?.restoredCanonicalId ?? "none"
      }
      data-saved-scene-requested-depth={
        savedSceneRestoration?.requestedPresentationDepth ?? "none"
      }
      data-saved-scene-resolved-depth={
        savedSceneRestoration?.resolvedPresentationDepth ?? "none"
      }
      data-saved-scene-truth-source={
        savedSceneRestoration?.truthSource ?? "none"
      }
      data-saved-scene-unavailable={
        savedSceneRestoration?.unavailableIds?.join(",") || "none"
      }
      data-saved-scene-resolution-status={
        savedSceneAccessResolution?.status ?? "none"
      }
      data-saved-scene-resolution-source={
        savedSceneAccessResolution?.source ?? "none"
      }
      data-saved-scene-resolution-match={
        savedSceneAccessResolution?.scene?.sceneId ?? "none"
      }
      data-saved-scene-mutation-status={savedSceneMutation?.status ?? "none"}
      data-saved-scene-mutation-kind={savedSceneMutation?.kind ?? "none"}
      data-saved-scene-mutation-id={savedSceneMutation?.sceneId ?? "none"}
      data-default-saved-scene={
        managerSavedScenes.find((scene) => scene.kind === "DEFAULT_MANAGER")?.sceneId ??
        "none"
      }
      data-selected-data-object-id={selectedDataObjectId ?? "none"}
      data-staged-data-object-ids={dataObjectStage.diagnostics.dataObjectIds.join(",") || "none"}
      data-staged-data-object-count={String(dataObjectStage.participants.length)}
      data-data-object-business-focus={interaction.focusedSubject?.id ?? "none"}
      data-data-object-projection-authority={dataObjectStage.identity}
      data-csv-removal-review-source={csvRemovalReviewSourceId ?? "none"}
      data-csv-semantic-awaiting-field={
        managerObjectSession.ncaConversationState?.pendingQuestion?.purpose === NCA_CSV_SEMANTIC_PURPOSE
          && managerObjectSession.ncaConversationState.pendingQuestion.valid
          ? managerObjectSession.ncaConversationState.pendingQuestion.relatedSubjectId ?? "none"
          : "none"
      }
      data-nexora-conversation-authority="executeNexoraConversationalExperience"
      data-nexora-final3-reference={NEXORA_FINAL3_NATURAL_REFERENCE_IDENTITY}
      data-nexora-final3-explain={NEXORA_FINAL3_EXECUTIVE_EXPLAIN_IDENTITY}
      data-nex-exp1="entrance-identity"
      data-nex-exp1-engine="NEX-EXP:1/NexoraEntranceManagerIdentityExperience"
      data-nex-exp1-mode={entranceSession.workspaceResolution}
      data-nex-exp1-state={entranceSession.state}
      data-nex-exp1-sufficiency={entranceSession.identity.sufficiency}
      data-nex-exp1-center={entranceSession.centerSubjectId ?? "none"}
      data-nex-exp1-object-count={String(dataRealityExperience.catalog.objects.length)}
      data-executive-experience-context={experienceContext}
      data-nex-ent1="entrance-introduction"
      data-nex-ent1-engine="NEX-ENT:1/NexoraEntranceAndIntroduction"
      data-nex-ent1-state={guidedEntranceOf(entranceSession).state}
      data-nex-ent1-introduced={
        guidedEntranceOf(entranceSession).introduced ? "true" : "false"
      }
      data-nex-ent1-seeded={
        guidedEntranceOf(entranceSession).introductionSeeded ? "true" : "false"
      }
      data-nex-ent2="stage-education"
      data-nex-ent2-engine="NEX-ENT:2/StageWorkspaceEducation"
      data-nex-ent2-state={stageEducationOf(entranceSession).state}
      data-nex-ent2-focus={
        stageEducationOf(entranceSession).focusDemonstrated ? "true" : "false"
      }
      data-nex-ent2-interacted={
        stageEducationOf(entranceSession).managerInteracted ? "true" : "false"
      }
      data-nex-ent3="object-education"
      data-nex-ent3-engine="NEX-ENT:3/ObjectLanguageEducation"
      data-nex-ent3-state={objectEducationOf(entranceSession).state}
      data-nex-ent3-object={
        objectEducationOf(entranceSession).currentObjectId ?? "none"
      }
      data-nex-conv="conversation-kernel"
      data-nex-conv-engine="NEX-CONV:1/ConversationKernel"
      data-nex-conv-subject={
        conversationContinuityOf(entranceSession).working.lastDecision?.subjectId ??
        "none"
      }
      data-nex-conv-purpose={
        conversationContinuityOf(entranceSession).working.lastDecision?.purpose ??
        "none"
      }
      data-nex-conv-move={
        conversationContinuityOf(entranceSession).working.lastDecision?.move ?? "none"
      }
      data-nex-conv-coverage={
        conversationContinuityOf(entranceSession).working.lastDecision?.progression ??
        "none"
      }
      data-nex-conv-reason={
        conversationContinuityOf(entranceSession).working.lastDecision?.reason ??
        "none"
      }
      data-nex-conv2="conversation-thread"
      data-nex-conv2-engine="NEX-CONV:2/ConversationThreadIntelligence"
      data-nex-conv2-objective={
        conversationContinuityOf(entranceSession).working.conversationThread
          ?.objective ?? "none"
      }
      data-nex-conv2-subject={
        conversationContinuityOf(entranceSession).working.conversationThread
          ?.primarySubject ?? "none"
      }
      data-nex-conv2-status={
        conversationContinuityOf(entranceSession).working.conversationThread
          ?.status ?? "none"
      }
      data-nex-conv2-covered={
        conversationContinuityOf(entranceSession).working.conversationThread
          ?.coveredPurposes.map((item) => item.purpose)
          .join(",") || "none"
      }
      data-nex-conv2-turn={
        conversationContinuityOf(entranceSession).working.lastThreadDecision
          ?.turnMove ?? "none"
      }
      data-nex-conv2-move={
        conversationContinuityOf(entranceSession).working.lastThreadDecision
          ?.resolvedMove ?? "none"
      }
      data-nex-conv2-reason={
        conversationContinuityOf(entranceSession).working.lastThreadDecision
          ?.reason ?? "none"
      }
      data-nex-conv-action={
        conversationContinuityOf(entranceSession).working.lastActionResult
          ?.requestedCapability ?? "none"
      }
      data-nex-conv-action-result={
        conversationContinuityOf(entranceSession).working.lastActionResult?.status ??
        "none"
      }
      data-nex-conv-action-from={
        conversationContinuityOf(entranceSession).working.lastActionResult
          ?.previousSubjectId ?? "none"
      }
      data-nex-conv-action-to={
        conversationContinuityOf(entranceSession).working.lastActionResult
          ?.resultingSubjectId ?? "none"
      }
      data-nex-conv-parity={(() => {
        const actionResult =
          conversationContinuityOf(entranceSession).working.lastActionResult;
        if (actionResult == null) return "none";
        const conversationSubject =
          conversationContinuityOf(entranceSession).working.conversationThread
            ?.primarySubject ?? null;
        const lessonSubject = objectEducationOf(entranceSession).currentObjectId ?? null;
        if (
          actionResult.status === "SUCCEEDED" &&
          actionResult.resultingSubjectId === conversationSubject &&
          actionResult.resultingSubjectId === lessonSubject
        ) {
          return "PASS";
        }
        return actionResult.status === "SUCCEEDED" ? "MISMATCH" : "none";
      })()}
      data-canonical-approved-decision-count={String(
        decisionRuntime.adapter.listDecisions().filter((item) => item.status === "Approved").length,
      )}
      data-canonical-execution-count={String(executionRuntime.listExecutions().length)}
      data-eca-2="executive-intent-action-plan"
      data-eca-2-engine={ECA_EXECUTIVE_ACTION_PLAN_IDENTITY}
      data-eca-2-intent={ecaActionPlan?.intent ?? "none"}
      data-advisor-data-route={dataAdvDiagnostics?.advisorDataRoute ?? "none"}
      data-data-conversation-intent={dataAdvDiagnostics?.dataConversationIntent ?? "none"}
      data-data-library-query-detected={dataAdvDiagnostics?.dataLibraryQueryDetected ? "true" : "false"}
      data-data-concept-query-detected={dataAdvDiagnostics?.dataConceptQueryDetected ? "true" : "false"}
      data-data-source-query-detected={dataAdvDiagnostics?.dataSourceQueryDetected ? "true" : "false"}
      data-specific-source-reference={dataAdvDiagnostics?.specificSourceReference ?? "none"}
      data-data-library-source-count={String(dataAdvDiagnostics?.dataLibrarySourceCount ?? 0)}
      data-active-source-count={String(dataAdvDiagnostics?.activeSourceCount ?? 0)}
      data-pending-source-count={String(dataAdvDiagnostics?.pendingSourceCount ?? 0)}
      data-historical-source-count={String(dataAdvDiagnostics?.historicalSourceCount ?? 0)}
      data-resolved-source-ids={dataAdvDiagnostics?.resolvedSourceIds.join("|") || "none"}
      data-resolved-source-names={dataAdvDiagnostics?.resolvedSourceNames.join("|") || "none"}
      data-source-status={dataAdvDiagnostics?.sourceStatus.join("|") || "none"}
      data-semantic-trust-summary={dataAdvDiagnostics?.semanticTrustSummary ?? "none"}
      data-data-adv-projection-consumed={dataAdvDiagnostics?.dataAdvProjectionConsumed ? "true" : "false"}
      data-data-reality-consumed={dataAdvDiagnostics?.dataRealityConsumed ? "true" : "false"}
      data-provenance-consumed={dataAdvDiagnostics?.provenanceConsumed ? "true" : "false"}
      data-generic-entity-fallback-used={dataAdvDiagnostics?.genericEntityFallbackUsed ? "true" : "false"}
      data-outcome-clarification-used={dataAdvDiagnostics?.outcomeClarificationUsed ? "true" : "false"}
      data-stage-fallback-used={dataAdvDiagnostics?.stageFallbackUsed ? "true" : "false"}
      data-product-fallback-used={dataAdvDiagnostics?.productFallbackUsed ? "true" : "false"}
      data-eca-2-next-action={ecaActionPlan?.nextAction ?? "none"}
      data-eca-2-authority={ecaActionPlan?.authorityTarget ?? "none"}
      data-eca-3="executive-initiative-judgment"
      data-eca-3-engine={ECA_EXECUTIVE_INITIATIVE_IDENTITY}
      data-eca-3-intervene={ecaInitiativeJudgment?.shouldIntervene ? "true" : "false"}
      data-eca-3-reason={ecaInitiativeJudgment?.reason ?? "none"}
      data-eca-3-strength={ecaInitiativeJudgment?.strength ?? "none"}
      data-eca-3-suppression={ecaInitiativeJudgment?.suppressionReason ?? "none"}
      data-eca-3-writes={ecaInitiativeJudgment?.boundaries.mutatesBusinessState ? "true" : "false"}
      data-eca-4="executive-information-need"
      data-eca-4-engine={ECA_EXECUTIVE_INFORMATION_NEED_IDENTITY}
      data-eca-4-action={ecaInformationNeedJudgment?.acquisitionAction ?? "none"}
      data-eca-4-ask={ecaInformationNeedJudgment?.shouldAsk ? "true" : "false"}
      data-eca-4-type={ecaInformationNeedJudgment?.primaryNeed?.informationType ?? "none"}
      data-eca-4-status={ecaInformationNeedJudgment?.primaryNeed?.currentStatus ?? "none"}
      data-eca-4-necessity={ecaInformationNeedJudgment?.primaryNeed?.necessity ?? "none"}
      data-eca-4-source={ecaInformationNeedJudgment?.primaryNeed?.sourceCandidates[0]?.source ?? "none"}
      data-eca-4-writes={ecaInformationNeedJudgment?.boundaries.mutatesBusinessState ? "true" : "false"}
      data-eca-4-clarify-engine={ecaInformationNeedJudgment?.boundaries.createsSecondClarificationEngine ? "true" : "false"}
      data-eca-4-subject={ecaInformationNeedJudgment?.primaryNeed?.subject?.label ?? "none"}
      data-eca-4-consumed={ecaInformationNeedJudgment?.advisorConsumedInformationNeed ? "true" : "false"}
      data-eca-5="executive-answer-intake"
      data-eca-5-engine={ECA_EXECUTIVE_ANSWER_INTAKE_IDENTITY}
      data-eca-5-bound={ecaAnswerIntakeJudgment?.bound ? "true" : "false"}
      data-eca-5-type={ecaAnswerIntakeJudgment?.answerType ?? "none"}
      data-eca-5-complete={ecaAnswerIntakeJudgment?.completeness ?? "none"}
      data-eca-5-confidence={ecaAnswerIntakeJudgment?.confidence ?? "none"}
      data-eca-5-conflict={ecaAnswerIntakeJudgment?.conflict ?? "none"}
      data-eca-5-action={ecaAnswerIntakeJudgment?.intakeAction ?? "none"}
      data-eca-5-need={ecaAnswerIntakeJudgment?.needSatisfaction ?? "none"}
      data-eca-5-writes={ecaAnswerIntakeJudgment?.boundaries.mutatesBusinessState ? "true" : "false"}
      data-eca-5-stale-yes={ecaAnswerIntakeJudgment?.staleConfirmation ? "true" : "false"}
      data-eca-6="executive-dialogue-strategy"
      data-eca-6-engine={ECA_EXECUTIVE_DIALOGUE_STRATEGY_IDENTITY}
      data-eca-6-objective={ecaDialogueStrategy?.objectiveType ?? "none"}
      data-eca-6-lifecycle={ecaDialogueStrategy?.lifecycle ?? "none"}
      data-eca-6-relation={ecaDialogueStrategy?.relationshipToCurrentTurn ?? "none"}
      data-eca-6-milestone={ecaDialogueStrategy?.recommendedMilestone ?? "none"}
      data-eca-6-current-milestone={ecaDialogueStrategy?.currentMilestone ?? "none"}
      data-eca-6-return={ecaDialogueStrategy?.returnToObjective ? "true" : "false"}
      data-eca-6-writes={ecaDialogueStrategy?.boundaries.mutatesBusinessState ? "true" : "false"}
      data-eca-6-second-store={ecaDialogueStrategy?.boundaries.createsSecondObjectiveStore ? "true" : "false"}
      data-eca-7="executive-recommendation-readiness"
      data-eca-7-engine={ECA_EXECUTIVE_RECOMMENDATION_IDENTITY}
      data-eca-7-requested={ecaRecommendationJudgment?.recommendationRequested ? "true" : "false"}
      data-eca-7-readiness={ecaRecommendationJudgment?.readiness ?? "none"}
      data-eca-7-decision-readiness={ecaRecommendationJudgment?.decisionReadiness ?? "none"}
      data-eca-7-type={ecaRecommendationJudgment?.recommendationType ?? "none"}
      data-eca-7-strength={ecaRecommendationJudgment?.strength ?? "none"}
      data-eca-7-option={ecaRecommendationJudgment?.recommendedOption?.label ?? "none"}
      data-eca-7-writes={ecaRecommendationJudgment?.boundaries.mutatesBusinessState ? "true" : "false"}
      data-eca-7-decision-engine={ecaRecommendationJudgment?.boundaries.createsSecondDecisionEngine ? "true" : "false"}
      data-eca-8="executive-commitment-dialogue"
      data-eca-8-engine={ECA_EXECUTIVE_COMMITMENT_IDENTITY}
      data-eca-8-state={ecaCommitmentJudgment?.commitmentState ?? "none"}
      data-eca-8-target-resolution={ecaCommitmentJudgment?.targetResolution ?? "none"}
      data-eca-8-challenge={ecaCommitmentJudgment?.preDecisionChallenge ?? "none"}
      data-eca-8-confirmation={ecaCommitmentJudgment?.confirmationRequired ? "true" : "false"}
      data-eca-8-handoff={ecaCommitmentJudgment?.canonicalHandoffAllowed ? "true" : "false"}
      data-eca-8-writes={ecaCommitmentJudgment?.boundaries.mutatesBusinessState ? "true" : "false"}
      data-eca-8-second-writer={ecaCommitmentJudgment?.boundaries.createsSecondDecisionWriter ? "true" : "false"}
      data-eca-8-starts-execution={ecaCommitmentJudgment?.boundaries.startsExecution ? "true" : "false"}
      data-eca-9="executive-execution-readiness"
      data-eca-9-engine={ECA_EXECUTIVE_EXECUTION_READINESS_IDENTITY}
      data-eca-9-state={ecaExecutionReadinessJudgment?.postDecisionState ?? "none"}
      data-eca-9-readiness={ecaExecutionReadinessJudgment?.readiness ?? "none"}
      data-eca-9-intent={ecaExecutionReadinessJudgment?.managerIntent ?? "none"}
      data-eca-9-gap={ecaExecutionReadinessJudgment?.primaryGap ?? "none"}
      data-eca-9-create={ecaExecutionReadinessJudgment?.canonicalCreateAllowed ? "true" : "false"}
      data-eca-9-start={ecaExecutionReadinessJudgment?.canonicalStartAllowed ? "true" : "false"}
      data-eca-9-writes={ecaExecutionReadinessJudgment?.boundaries.mutatesBusinessState ? "true" : "false"}
      data-eca-9-second-writer={ecaExecutionReadinessJudgment?.boundaries.createsSecondExecutionWriter ? "true" : "false"}
      data-eca-9-starts-execution={ecaExecutionReadinessJudgment?.boundaries.startsExecution ? "true" : "false"}
      data-eca-10="live-execution-dialogue"
      data-eca-10-engine={ECA_LIVE_EXECUTION_IDENTITY}
      data-eca-10-live={ecaLiveExecutionJudgment?.liveState ?? "none"}
      data-eca-10-track={ecaLiveExecutionJudgment?.trackStatus ?? "none"}
      data-eca-10-deviation={ecaLiveExecutionJudgment?.deviation ?? "none"}
      data-eca-10-intent={ecaLiveExecutionJudgment?.managerIntent ?? "none"}
      data-eca-10-attention={ecaLiveExecutionJudgment?.primaryAttentionItem ?? "none"}
      data-eca-10-writes={ecaLiveExecutionJudgment?.boundaries.mutatesBusinessState ? "true" : "false"}
      data-eca-10-second-writer={ecaLiveExecutionJudgment?.boundaries.createsSecondExecutionWriter ? "true" : "false"}
      data-eca-10-monitor={ecaLiveExecutionJudgment?.boundaries.createsMonitoringDaemon ? "true" : "false"}
      data-eca-10-initiative={ecaLiveExecutionJudgment?.boundaries.createsSecondInitiativeEngine ? "true" : "false"}
      data-eca-11="outcome-dialogue"
      data-eca-11-engine={ECA_OUTCOME_DIALOGUE_IDENTITY}
      data-eca-11-state={ecaOutcomeJudgment?.observationState ?? "none"}
      data-eca-11-intent={ecaOutcomeJudgment?.managerIntent ?? "none"}
      data-eca-11-baseline={ecaOutcomeJudgment?.baselineComparison ?? "none"}
      data-eca-11-target={ecaOutcomeJudgment?.targetComparison ?? "none"}
      data-eca-11-overall={ecaOutcomeJudgment?.overallInterpretation ?? "none"}
      data-eca-11-attribution={ecaOutcomeJudgment?.attribution ?? "none"}
      data-eca-11-writes={ecaOutcomeJudgment?.boundaries.mutatesBusinessState ? "true" : "false"}
      data-eca-11-learning={ecaOutcomeJudgment?.boundaries.writesLearning ? "true" : "false"}
      data-eca-11-second-writer={ecaOutcomeJudgment?.boundaries.createsSecondOutcomeWriter ? "true" : "false"}
      data-eca-12="learning-reassessment-closure"
      data-eca-12-engine={ECA_LEARNING_CLOSURE_IDENTITY}
      data-eca-12-learning={ecaLearningClosureJudgment?.learningState ?? "none"}
      data-eca-12-closure={ecaLearningClosureJudgment?.closureState ?? "none"}
      data-eca-12-reassess={ecaLearningClosureJudgment?.reassessmentWarranted ? "true" : "false"}
      data-eca-12-writes={ecaLearningClosureJudgment?.boundaries.mutatesBusinessState ? "true" : "false"}
      data-eca-12-app4={ecaLearningClosureJudgment?.boundaries.writesApp4 ? "true" : "false"}
      data-eca-12-second-engine={ecaLearningClosureJudgment?.boundaries.createsSecondLearningEngine ? "true" : "false"}
      data-eca-12-objective-store={ecaLearningClosureJudgment?.boundaries.createsSecondObjectiveStore ? "true" : "false"}
      data-nex-ent4="conversation-education"
      data-nex-ent4-engine="NEX-ENT:4/AdvisorGuidedConversation"
      data-nex-ent4-state={conversationEducationOf(entranceSession).state}
      data-nex-ent5="attention-education"
      data-nex-ent5-engine="NEX-ENT:5/GuidedAttentionEducation"
      data-nex-ent5-state={attentionEducationOf(entranceSession).state}
      data-nex-ent6="data-education"
      data-nex-ent6-engine="NEX-ENT:6/DataEvidenceEducation"
      data-nex-ent6-state={dataEducationOf(entranceSession).state}
      data-nex-ent6-example={
        dataEducationOf(entranceSession).examplePath ? "true" : "false"
      }
      data-nex-ent7="visual-education"
      data-nex-ent7-engine="NEX-ENT:7/VisualIntelligenceEducation"
      data-nex-ent7-state={visualEducationOf(entranceSession).state}
      data-nex-ent8="decision-loop-education"
      data-nex-ent8-engine="NEX-ENT:8/DecisionLoopEducation"
      data-nex-ent8-state={decisionLoopEducationOf(entranceSession).state}
      data-nex-ent9="trust-review"
      data-nex-ent9-engine="NEX-ENT:9/TrustReview"
      data-nex-ent9-state={trustReviewOf(entranceSession).state}
      data-nex-ent10="personal-demo-handoff"
      data-nex-ent10-engine="NEX-ENT:10/PersonalDemoHandoff"
      data-nex-ent10-state={personalDemoHandoffOf(entranceSession).state}
      data-visual-view={visualView.view ? "present" : "none"}
      data-visual-purpose={visualView.view?.purpose ?? "none"}
      data-visual-representation={visualView.view?.representation ?? "none"}
      data-cei2-subject={visualizationRoute?.subjectId ?? "none"}
      data-cei2-nexo-family={visualizationRoute?.nexoFamily ?? "none"}
      data-cei2-recipe-family={visualizationRoute?.recipeFamily ?? "none"}
      data-cei2-route-status={visualizationRoute?.stageProjection.status ?? "none"}
      data-cei2-observation-count={String(visualizationRoute?.observationIds.length ?? 0)}
      data-cei2-dir-vi={visualView.view?.representation ?? "none"}
      data-guided-attention-target={guidedAttention.presentation?.target ?? "none"}
      data-guided-attention-availability={
        guidedAttention.presentation?.availability ?? "none"
      }
      data-guided-attention-cue={guidedAttention.presentation?.cue ?? "none"}
      data-guided-attention-active={
        guidedAttention.presentation?.cue ? "true" : "false"
      }
      data-nex-exp2="goal-discovery"
      data-nex-exp2-engine="NEX-EXP:2/GoalDiscoveryGoalObjectEmergence"
      data-nex-exp2-state={entranceSession.goalDiscovery?.state ?? "none"}
      data-nex-exp2-sufficiency={
        entranceSession.goalDiscovery?.context.sufficiency ?? "none"
      }
      data-nex-exp2-goal={
        entranceSession.goalDiscovery?.object?.displayName ?? "none"
      }
      data-nex-exp2-confirmed={
        entranceSession.goalDiscovery?.context.managerConfirmed
          ? "true"
          : "false"
      }
      data-nex-exp3="reality-discovery"
      data-nex-exp3-engine="NEX-EXP:3/CurrentRealityExecutiveContextDiscovery"
      data-nex-exp3-state={entranceSession.realityDiscovery?.state ?? "none"}
      data-nex-exp3-sufficiency={
        entranceSession.realityDiscovery?.context.sufficiency ?? "none"
      }
      data-nex-exp3-gap={
        entranceSession.realityDiscovery?.context.gap?.status ?? "none"
      }
      data-nex-exp3-object-count={String(
        entranceSession.realityDiscovery?.objects.length ?? 0,
      )}
      data-nex-exp4="issue-discovery"
      data-nex-exp4-engine="NEX-EXP:4/ProblemRiskOpportunityDiscovery"
      data-nex-exp4-state={entranceSession.issueDiscovery?.state ?? "none"}
      data-nex-exp4-object-count={String(
        entranceSession.issueDiscovery?.objects.length ?? 0,
      )}
      data-nex-exp4-kinds={
        entranceSession.issueDiscovery?.objects
          .map((entry) => entry.kind)
          .join(",") || "none"
      }
      data-nex-exp5="scenario-discovery"
      data-nex-exp5-engine="NEX-EXP:5/ScenarioOptionDiscovery"
      data-nex-exp5-state={entranceSession.scenarioDiscovery?.state ?? "none"}
      data-nex-exp5-object-count={String(
        entranceSession.scenarioDiscovery?.scenarios.length ?? 0,
      )}
      data-nex-exp6="scenario-comparison"
      data-nex-exp6-engine="NEX-EXP:6/ScenarioComparisonTradeoffRecommendation"
      data-nex-exp6-state={entranceSession.scenarioComparison?.state ?? "none"}
      data-nex-exp6-recommendation={
        entranceSession.scenarioComparison?.recommendation?.recommendationStatus ??
        "none"
      }
      data-nex-exp6-recommended-id={
        entranceSession.scenarioComparison?.recommendation?.recommendedScenarioId ??
        "none"
      }
      data-nex-exp6-commits-decision="false"
      data-nex-exp7="decision-commitment"
      data-nex-exp7-engine="NEX-EXP:7/ManagerDecisionCommitmentExperience"
      data-nex-exp7-state={entranceSession.decisionExperience?.state ?? "none"}
      data-nex-exp7-committed={
        entranceSession.decisionExperience?.canonicalRecord?.status === "Approved"
          ? "true"
          : "false"
      }
      data-nex-exp7-starts-execution="false"
      data-nex-exp8="execution-planning"
      data-nex-exp8-engine="NEX-EXP:8/ExecutionPlanningCommitmentToAction"
      data-nex-exp8-state={entranceSession.executionPlanning?.state ?? "none"}
      data-nex-exp8-readiness={
        entranceSession.executionPlanning?.plan?.readiness ?? "none"
      }
      data-nex-exp8-runtime={
        entranceSession.executionPlanning?.canonicalStatus ?? "none"
      }
      data-nex-exp8-started={
        entranceSession.executionPlanning?.canonicalStatus === "in-progress"
          ? "true"
          : "false"
      }
      data-nex-exp9="outcome-monitoring"
      data-nex-exp9-engine="NEX-EXP:9/OutcomeMonitoringGoalImpactExperience"
      data-nex-exp9-state={entranceSession.outcomeMonitoring?.state ?? "none"}
      data-nex-exp9-impact={
        entranceSession.outcomeMonitoring?.context?.goalImpact.state ?? "none"
      }
      data-nex-exp9-starts-learning="false"
      data-nex-exp10="learning-reassessment"
      data-nex-exp10-engine="NEX-EXP:10/LearningReassessmentNextExecutiveCycle"
      data-nex-exp10-state={
        entranceSession.learningReassessment?.state ?? "none"
      }
      data-nex-exp10-route={
        entranceSession.learningReassessment?.cycle?.reassessmentRoute ?? "none"
      }
      data-nex-exp10-commits-decision="false"
      data-nex-e2e1="full-executive-experience"
      data-nex-e2e1-engine="NEX-E2E:1/FullExecutiveExperienceEndToEndCertification"
      data-nex-e2e1-creates-exp11="false"
      data-nex-mvp-final="real-manager-mvp"
      data-nex-mvp-final-engine="NEX-MVP-FINAL:1/RealManagerMvpCertification"
      data-nex-mvp-final61="natural-language-understanding"
      data-nex-mvp-final61-engine={nexoraMvpFinal61NluIdentity}
      data-nex-mvp-final62="conversation-context-continuity"
      data-nex-mvp-final62-engine={nexoraMvpFinal62ContinuityIdentity}
      data-nex-mvp-final63="smart-clarification-correction"
      data-nex-mvp-final63-engine={nexoraMvpFinal63ClarificationIdentity}
      data-nex-mvp-final64="trusted-executive-communication"
      data-nex-mvp-final64-engine={nexoraMvpFinal64CommunicationIdentity}
      data-nex-mvp-final65="guidance-self-knowledge"
      data-nex-mvp-final65-engine={nexoraMvpFinal65GuidanceIdentity}
      data-nex-mvp-final66="type-c-manager-conversation"
      data-nex-mvp-final66-engine={nexoraMvpFinal66TypeCIdentity}
      data-nca1="manager-conversation-architecture"
      data-nca1-engine={nexoraNca1Identity}
      data-nca2="conversational-context-dialogue-state"
      data-nca2-engine={nexoraNca2Identity}
      data-nca2-move={conversationalLastTrace?.nca2Move ?? ""}
      data-nca2-topic={conversationalLastTrace?.nca2Topic ?? ""}
      data-nca2-subject={conversationalLastTrace?.nca2Subject ?? ""}
      data-nca2-pending={conversationalLastTrace?.nca2Pending ?? ""}
      data-nca2-thread={conversationalLastTrace?.nca2ThreadState ?? ""}
      data-nca3="clarification-information-gap-executive-question"
      data-nca3-engine={nexoraNca3Identity}
      data-nca3-mode={conversationalLastTrace?.nca3Mode ?? ""}
      data-nca3-ask={conversationalLastTrace?.nca3ShouldAsk === true ? "true" : "false"}
      data-nca3-sufficiency={conversationalLastTrace?.nca3Sufficiency ?? ""}
      data-nca3-gap={conversationalLastTrace?.nca3Gap ?? ""}
      data-nca4="executive-advisory-reasoning-recommendation-dialogue"
      data-nca4-engine={nexoraNca4Identity}
      data-nca4-move={conversationalLastTrace?.nca4Move ?? ""}
      data-nca4-status={conversationalLastTrace?.nca4Status ?? ""}
      data-nca4-option={conversationalLastTrace?.nca4Option ?? ""}
      data-nca4-strength={conversationalLastTrace?.nca4Strength ?? ""}
      data-nca4-confidence={conversationalLastTrace?.nca4Confidence ?? ""}
      data-nca4-advise={conversationalLastTrace?.nca4Advise === true ? "true" : "false"}
      data-nca5="proactive-executive-advisor-conversational-initiative"
      data-nca5-engine={nexoraNca5Identity}
      data-nca5-initiate={conversationalLastTrace?.nca5Initiate === true ? "true" : "false"}
      data-nca5-behavior={conversationalLastTrace?.nca5Behavior ?? ""}
      data-nca5-priority={conversationalLastTrace?.nca5Priority ?? ""}
      data-nca5-interrupt={conversationalLastTrace?.nca5Interrupt === true ? "true" : "false"}
      data-nca5-subject={conversationalLastTrace?.nca5Subject ?? ""}
      data-nca6="manager-model-communication-adaptation-trust"
      data-nca6-engine={nexoraNca6Identity}
      data-nca6-depth={conversationalLastTrace?.nca6Depth ?? ""}
      data-nca6-framing={conversationalLastTrace?.nca6Framing ?? ""}
      data-nca6-structure={conversationalLastTrace?.nca6Structure ?? ""}
      data-nca6-familiarity={conversationalLastTrace?.nca6Familiarity ?? ""}
      data-nca6-role={conversationalLastTrace?.nca6Role ?? ""}
      data-nca7="end-to-end-conversation-orchestration-final"
      data-nca7-engine={nexoraNca7Identity}
      data-nca7-owner={conversationalLastTrace?.nca7Owner ?? ""}
      data-nca7-rank={conversationalLastTrace?.nca7Rank ?? ""}
      data-nca7-ask={conversationalLastTrace?.nca7Ask === true ? "true" : "false"}
      data-nca7-advise={conversationalLastTrace?.nca7Advise === true ? "true" : "false"}
      data-nca7-initiate={conversationalLastTrace?.nca7Initiate === true ? "true" : "false"}
      data-nca-need={conversationalLastTrace?.ncaNeed ?? ""}
      data-nxa1-role={conversationalLastTrace?.nxaRole ?? ""}
      data-nxa1-need={conversationalLastTrace?.nxaNeed ?? ""}
      data-nxa1-referent={conversationalLastTrace?.nxaReferent ?? ""}
      data-nxa1-navigation={conversationalLastTrace?.nxaNavigationAllowed ? "true" : "false"}
      data-nxa2-behavior={conversationalLastTrace?.nxa2Behavior ?? ""}
      data-nxa2-value={conversationalLastTrace?.nxa2Valuable ? "true" : "false"}
      data-nxa2-gap={conversationalLastTrace?.nxa2QuestionGap ?? ""}
      data-nxa3-goal={conversationalLastTrace?.nxa3Goal ?? ""}
      data-nxa3-focus={conversationalLastTrace?.nxa3Focus ?? ""}
      data-nxa3-causal={conversationalLastTrace?.nxa3CausalStatus ?? ""}
      data-nxa3-recommendation={conversationalLastTrace?.nxa3RecommendationStatus ?? ""}
      data-nxa3-decision={conversationalLastTrace?.nxa3DecisionState ?? ""}
      data-nxa3-execution={conversationalLastTrace?.nxa3ExecutionState ?? ""}
      data-nxa3-outcome={conversationalLastTrace?.nxa3OutcomeState ?? ""}
      data-nxa3-change={conversationalLastTrace?.nxa3ChangeKind ?? ""}
      data-nxa4-disposition={conversationalLastTrace?.nxa4Disposition ?? ""}
      data-nxa4-intensity={conversationalLastTrace?.nxa4Intensity ?? ""}
      data-nxa4-materiality={conversationalLastTrace?.nxa4Materiality ?? ""}
      data-nxa4-evidence={conversationalLastTrace?.nxa4Evidence ?? ""}
      data-nxa4-novelty={conversationalLastTrace?.nxa4Novelty ?? ""}
      data-nxa5-judgment={conversationalLastTrace?.nxa5JudgmentType ?? ""}
      data-nxa5-preferred={conversationalLastTrace?.nxa5Preferred ?? ""}
      data-nxa5-recommendation={conversationalLastTrace?.nxa5RecommendationType ?? ""}
      data-nxa5-strength={conversationalLastTrace?.nxa5Strength ?? ""}
      data-nxa5-readiness={conversationalLastTrace?.nxa5Readiness ?? ""}
      data-nca-behavior={conversationalLastTrace?.ncaBehavior ?? ""}
      data-nca-sufficient={
        conversationalLastTrace?.ncaSufficient === true ? "true" : "false"
      }
      data-nca-capability={conversationalLastTrace?.ncaCapability ?? ""}
      data-nlu-raw={conversationalLastTrace ? conversationalLastTrace.utterance : ""}
      data-nlu-communicative-intent={
        conversationalLastTrace?.nluCommunicativeIntent ?? ""
      }
      data-nlu-operation={conversationalLastTrace?.nluRequestedOperation ?? ""}
      data-nlu-subject={conversationalLastTrace?.nluSubject ?? ""}
      data-nlu-question-type={conversationalLastTrace?.nluQuestionType ?? ""}
      data-nlu-confidence={conversationalLastTrace?.nluConfidence ?? ""}
      data-nlu-ambiguity={
        conversationalLastTrace?.nluAmbiguity === true ? "true" : "false"
      }
      data-nlu-authority={conversationalLastTrace?.nluAuthority ?? ""}
      data-continuity-provenance={
        conversationalLastTrace?.continuityProvenance ?? ""
      }
      data-continuity-move={conversationalLastTrace?.continuityMove ?? ""}
      data-continuity-subject={conversationalLastTrace?.continuitySubject ?? ""}
      data-continuity-confidence={
        conversationalLastTrace?.continuityConfidence ?? ""
      }
      data-continuity-ambiguity={
        conversationalLastTrace?.continuityAmbiguity === true ? "true" : "false"
      }
      data-continuity-active={
        conversationalLastTrace?.continuityActiveSubject ?? ""
      }
      data-continuity-investigation={
        conversationalLastTrace?.continuityInvestigation ?? ""
      }
      data-continuity-previous={
        conversationalLastTrace?.continuityPreviousSubject ?? ""
      }
      data-clarification-required={
        conversationalLastTrace?.clarificationRequired === true ? "true" : "false"
      }
      data-clarification-action={conversationalLastTrace?.clarificationAction ?? ""}
      data-clarification-reason={conversationalLastTrace?.clarificationReason ?? ""}
      data-clarification-question={
        conversationalLastTrace?.clarificationQuestion ?? ""
      }
      data-clarification-candidates={
        String(conversationalLastTrace?.clarificationCandidates ?? 0)
      }
      data-clarification-consequence={
        conversationalLastTrace?.clarificationConsequence ?? ""
      }
      data-clarification-pending={
        managerObjectSession.pendingClarification ? "true" : "false"
      }
      data-clarification-resumed={
        conversationalLastTrace?.resumedOperation ?? ""
      }
      data-correction-detected={
        conversationalLastTrace?.correctionDetected === true ? "true" : "false"
      }
      data-correction-scope={conversationalLastTrace?.correctionScope ?? ""}
      data-correction-before={conversationalLastTrace?.correctionBefore ?? ""}
      data-correction-after={conversationalLastTrace?.correctionAfter ?? ""}
      data-communication-depth={conversationalLastTrace?.communicationDepth ?? ""}
      data-communication-claim-count={
        String(conversationalLastTrace?.communicationClaimCount ?? 0)
      }
      data-communication-challenge={
        conversationalLastTrace?.communicationChallenge === true ? "true" : "false"
      }
      data-communication-recommendation={
        conversationalLastTrace?.communicationRecommendation === true ? "true" : "false"
      }
      data-communication-uncertainty={
        conversationalLastTrace?.communicationUncertaintyPreserved === true
          ? "true"
          : "false"
      }
      data-communication-causal-validated={
        conversationalLastTrace?.communicationCausalValidated === true ? "true" : "false"
      }
      data-communication-decision-wording={
        conversationalLastTrace?.communicationDecisionWording ?? ""
      }
      data-communication-execution-wording={
        conversationalLastTrace?.communicationExecutionWording ?? ""
      }
      data-guidance-intent={conversationalLastTrace?.guidanceIntent ?? ""}
      data-guidance-action={conversationalLastTrace?.guidanceAction ?? ""}
      data-guidance-capability={conversationalLastTrace?.guidanceCapability ?? ""}
      data-guidance-availability={conversationalLastTrace?.guidanceAvailability ?? ""}
      data-guidance-prerequisite={conversationalLastTrace?.guidancePrerequisite ?? ""}
      data-guidance-selected={conversationalLastTrace?.guidanceSelected ?? ""}
      data-guidance-reason={conversationalLastTrace?.guidanceReason ?? ""}
      data-guidance-proactive={
        conversationalLastTrace?.guidanceProactiveEligible === true ? "true" : "false"
      }
      data-guidance-suppressed={
        conversationalLastTrace?.guidanceProactiveSuppressed ?? ""
      }
      data-guidance-authority={conversationalLastTrace?.guidanceAuthority ?? ""}
      data-nex-mvp-final-new-engine="false"
      data-nex-mvp="8"
      data-shell-identity={shellIdentity.id}
      data-shell-version={shellIdentity.version}
      data-mvp-baseline={nexoraManagerMvpReleaseBaselineIdentity}
      data-data-status-kind={dataStatus.kind}
      data-flow-identity="NEX-MVP:8/NexoraExecutiveFlowIntegration"
      data-nexora-dataset={datasetScenario}
      data-rdi2-active-import={activeCsvImport?.importId ?? "none"}
      data-rdi2-dataset-id={activeCsvDataset?.id ?? "none"}
      data-data-ux3-semantic-authority="RDI:2/NexoraCsvRealDataVerticalSlice"
      data-data-ux3-pending-field={
        managerObjectSession.ncaConversationState?.pendingQuestion?.purpose === "csv-semantic-clarification"
          ? managerObjectSession.ncaConversationState.pendingQuestion.relatedSubjectId ?? "none"
          : "none"
      }
      data-data-ux3-pending-source={
        managerObjectSession.ncaConversationState?.pendingQuestion?.purpose === "csv-semantic-clarification"
          ? managerObjectSession.ncaConversationState.activeTopic?.id ?? "none"
          : "none"
      }
      data-data-reality-stage-binding={
        dataRealityExperience.stageBinding.identity.identity
      }
      data-data-reality-runtime-state={
        dataRealityExperience.runtimeState.identity.identity
      }
      data-data-reality-advisor-binding={
        dataRealityAdvisorExperience.advisorBinding.identity.identity
      }
      data-data-reality-focus-attention={
        dataRealityFocusAttentionExperience.focusAttention.identity.identity
      }
      data-data-reality-scene-choreography={
        dataRealitySceneChoreography.choreography.identity.identity
      }
      data-data-reality-connections-context={
        dataRealityConnectionsContext.connectionsContext.identity.identity
      }
      data-primary-focus={
        dataRealityFocusAttentionExperience.focusAttention.primaryFocus ??
        "none"
      }
      data-recommended-focus={
        dataRealityFocusAttentionExperience.focusAttention.recommendedFocus ??
        "none"
      }
      data-choreography-anchor={
        dataRealitySceneChoreography.choreography.anchorObjectId ?? "none"
      }
      data-revealed-connection-count={String(
        dataRealityConnectionsContext.connectionsContext.relationshipSummary
          .revealedConnectionCount,
      )}
      data-competing-attention={
        dataRealityFocusAttentionExperience.focusAttention.sceneAttention
          .hasCompetingAttention
          ? "true"
          : "false"
      }
      data-active-workspace={application.workspace}
      data-presentation-state={application.presentationState}
      data-active-surface={application.activeSurface}
      data-environment-intent={application.environmentIntent}
      data-selected-subject={application.selectedSubject?.id ?? "none"}
      data-focused-subject={application.focusedSubject?.id ?? "none"}
      data-stage-scene-id={`${interaction.workspace}:${stageInteraction.presentationMode ?? interaction.mode}`}
      data-stage-scene-mode={stageInteraction.presentationMode ?? interaction.mode}
      data-stage-visible-actor-count={String(
        stageInteraction.scene.objects.filter(
          (entry) => (entry.spatialRole ?? "hidden") !== "hidden" && entry.disclosureState !== "hidden",
        ).length,
      )}
      data-stage-visible-actor-ids={
        stageInteraction.scene.objects
          .filter(
            (entry) => (entry.spatialRole ?? "hidden") !== "hidden" && entry.disclosureState !== "hidden",
          )
          .map((entry) => entry.id)
          .join("|") || "none"
      }
      data-stage-visible-actor-names={
        stageInteraction.scene.objects
          .filter(
            (entry) => (entry.spatialRole ?? "hidden") !== "hidden" && entry.disclosureState !== "hidden",
          )
          .map((entry) => entry.label)
          .join("|") || "none"
      }
      data-stage-focused-object-id={application.focusedSubject?.id ?? "none"}
      data-stage-selected-object-id={application.selectedSubject?.id ?? "none"}
      data-stage-presentation-source="stage-presentation"
      data-eca1-stage-awareness-consumed={
        (ecaWorkingContextRef.current?.stageContext.visible.length ?? 0) > 0 ? "true" : "false"
      }
      data-advisor-stage-query-detected={
        /on (?:the )?stage|what can i see|visible objects/i.test(
          lastManagerUtteranceRef.current ?? "",
        )
          ? "true"
          : "false"
      }
      data-interaction-mode={interaction.mode}
      data-timeline-workspace={timelineBridge.activeWorkspace}
      data-flow-chain={flowContext.chain.summaryLine}
      data-workflow-phase={workflowPresentation.phase}
      data-workflow-readiness={workflowPresentation.readiness}
      data-workflow-next-subject={
        workflowPresentation.nextAvailableSubject?.id ?? "none"
      }
      data-workflow-outcome={workflowPresentation.outcomeAvailability}
      data-workflow-learning={workflowPresentation.learningAvailability}
      data-theme-mode={theme}
      data-resolved-ui-theme={resolvedUiTheme}
      data-ux1="simplify-executive-page"
      data-mo1="interaction"
      data-mo1-active-object-id={managerObjectSession.activeObjectId ?? "none"}
      data-mo1-activation={managerObjectSession.activationSource}
      data-mo2="explain-engine"
      data-mo2-engine="MO:2/GenericExplainEngine"
      data-nexora-mo2-explain-identity={NEXORA_FINAL3_EXECUTIVE_EXPLAIN_IDENTITY}
      data-mo2-subject={managerObjectSession.activeObjectId ?? "none"}
      data-mo2-summary={conversationalLastTrace?.explanationSummary ?? ""}
      data-mo2-epistemic={conversationalLastTrace?.explanationEpistemic ?? ""}
      data-mo2-intent={conversationalLastTrace?.managerObjectIntent ?? ""}
      data-mo2-focus={conversationalLastTrace?.explanationFocus ?? ""}
      data-mo3="exploration"
      data-mo3-engine="MO:3/ObjectGuidedExecutiveExploration"
      data-mo3-state={conversationalLastTrace?.explorationState ?? ""}
      data-mo3-recommended={conversationalLastTrace?.recommendedPathLabel ?? ""}
      data-mo3-recommended-kind={conversationalLastTrace?.recommendedPathKind ?? ""}
      data-mo3-recommended-target={conversationalLastTrace?.recommendedPathTarget ?? ""}
      data-mo4="goal-navigation"
      data-mo4-engine="MO:4/GoalDirectedExecutiveNavigation"
      data-mo4-goal={conversationalLastTrace?.goalTitle ?? ""}
      data-mo4-source={conversationalLastTrace?.goalSource ?? ""}
      data-mo4-confirmed={
        conversationalLastTrace?.goalConfirmed === true ? "true" : "false"
      }
      data-mo4-direction={conversationalLastTrace?.navigationDirection ?? ""}
      data-mo4-target={conversationalLastTrace?.navigationPathTarget ?? ""}
      data-mo4-progress={conversationalLastTrace?.goalProgress ?? ""}
      data-mo5="journey"
      data-mo5-engine="MO:5/ExecutiveJourneyProgressIntelligence"
      data-mo5-phase={conversationalLastTrace?.journeyPhase ?? ""}
      data-mo5-state={conversationalLastTrace?.journeyState ?? ""}
      data-mo5-blocker={conversationalLastTrace?.journeyBlocker ?? ""}
      data-mo5-health={conversationalLastTrace?.journeyHealth ?? ""}
      data-mo6="attention"
      data-mo6-engine="MO:6/ExecutiveAttentionInterventionIntelligence"
      data-mo6-state={conversationalLastTrace?.attentionState ?? ""}
      data-mo6-primary={conversationalLastTrace?.attentionPrimary ?? ""}
      data-mo6-intervention={conversationalLastTrace?.attentionIntervention ?? ""}
      data-mo6-do-not-disturb={
        conversationalLastTrace?.attentionDoNotDisturb === true ? "true" : "false"
      }
      data-mo6-steals-focus="false"
      data-mo-int1="experience-integration"
      data-mo-int1-engine="MO-INT:1/ManagerObjectExecutiveExperienceIntegration"
      data-mo-int1-lane={conversationalLastTrace?.experienceLane ?? ""}
      data-mo-int1-context={conversationalLastTrace?.experienceCompactContext ?? ""}
      data-mo-int1-next={conversationalLastTrace?.experienceNextStep ?? ""}
      data-mo6-signal={
        conversationalLastTrace?.attentionIntervention === "DECISION_REQUIRED" ||
        conversationalLastTrace?.attentionIntervention === "ACTION_REQUIRED"
          ? "intervention-required"
          : conversationalLastTrace?.attentionDoNotDisturb === true
            ? "safe-to-continue"
            : conversationalLastTrace?.attentionState === "WATCH"
              ? "watch"
              : conversationalLastTrace?.attentionPrimary
                ? "primary-attention"
                : conversationalLastTrace?.attentionState === "ATTENTION" ||
                    conversationalLastTrace?.attentionState === "URGENT"
                  ? "attention"
                  : ""
      }
      style={{
        height: "100%",
        width: "100%",
        display: hostedSessionWatch.state === "expired" || hostedSessionWatch.state === "unavailable" ? "none" : "flex",
        flexDirection: "column",
        background: cockpit.bg,
        color: cockpit.text,
        fontFamily:
          'var(--font-geist-sans), "IBM Plex Sans", "Segoe UI", system-ui, sans-serif',
        overflow: "hidden",
        ["--nx-left-nav-width" as string]: "14.5rem",
      }}
    >
      {hostedSessionWatch.state === "expired" && typeof document !== "undefined"
        ? createPortal(
          <p
            role="status"
            data-testid="hosted-session-expired"
            style={{
              margin: 0,
              position: "fixed",
              inset: 0,
              zIndex: 80,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: cockpit.bg,
              color: cockpit.text,
              fontFamily: '"IBM Plex Sans", "Segoe UI", system-ui, sans-serif',
              fontSize: "1rem",
              padding: "2rem",
            }}
          >
            Your session has ended. Sign in again to continue.
          </p>,
          document.body,
        )
        : null}
      {hostedSessionWatch.state === "unavailable" && typeof document !== "undefined"
        ? createPortal(
          <p
            role="status"
            data-testid="hosted-session-unavailable"
            style={{
              margin: 0,
              position: "fixed",
              inset: 0,
              zIndex: 80,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: cockpit.bg,
              color: cockpit.text,
              fontFamily: '"IBM Plex Sans", "Segoe UI", system-ui, sans-serif',
              fontSize: "1rem",
              padding: "2rem",
            }}
          >
            Nexora could not confirm this session. Your records were not changed.
          </p>,
          document.body,
        )
        : null}
      <NexoraAutomaticMonitoringCoordinator
        workspaceId={dataWorkspaceId}
        activeSourceContextId={activeLiveObservation?.sourceContextId ?? activeCsvImport?.sourceContextId ?? null}
        onActiveObservation={onLiveObservationActivated}
      />
      {legacyOwnershipReview ? (
        <p role="status" data-testid="legacy-ownership-review">
          Some existing local records require an ownership review before they can be used with this account.
        </p>
      ) : null}
      {hostedBusinessNotice ? (
        <div role="status" data-testid="hosted-business-notice" style={{ margin: "0.6rem 0.9rem 0", color: "#fbbf24", fontSize: "0.82rem" }}>
          <p style={{ margin: 0 }}>{hostedBusinessNotice}</p>
          {hostedBusinessStatus === "legacy-pending" ? (
            <button
              type="button"
              data-testid="hosted-business-legacy-confirm"
              onClick={() => {
                void confirmHostedLegacyBusinessRecords(dataWorkspaceId).then((result) => {
                  if (result.ok) {
                    setHostedBusinessStatus("ready");
                    setHostedBusinessNotice(null);
                    return;
                  }
                  setHostedBusinessNotice(hostedBusinessSaveMessage(result.error));
                });
              }}
              style={{ marginTop: "0.35rem" }}
            >
              Confirm and save to Hosted storage
            </button>
          ) : null}
        </div>
      ) : null}
      {deploymentMode === "hosted" && hostedWorkspaceStatus === "unavailable" ? (
        <p role="alert" data-testid="customer-workspace-unavailable" style={{ margin: "0.6rem 0.9rem 0", color: "#fbbf24", fontSize: "0.82rem" }}>
          Your workspace is temporarily unavailable. Please try again.
        </p>
      ) : null}
      {deploymentMode === "hosted" && hostedWorkspaceStatus === "ready" && session.authenticated && hostedWorkspaces.length === 0 ? (
        <div data-testid="customer-first-use" style={{ margin: "0.7rem 0.9rem 0" }}>
          <p style={{ margin: 0, fontSize: "0.95rem", fontWeight: 600 }}>Welcome to Nexora</p>
          <p data-testid="customer-advisor-context" style={{ margin: "0.3rem 0 0", color: "#94a3b8", fontSize: "0.78rem" }}>
            Create a company or project to begin organizing your business information.
          </p>
        </div>
      ) : null}
      {deploymentMode === "hosted" && hostedWorkspaceStatus === "unavailable" ? (
        <p data-testid="customer-advisor-unavailable" style={{ margin: "0.35rem 0.9rem 0", color: "#94a3b8", fontSize: "0.78rem" }}>
          Your workspace information is currently unavailable. Please retry before continuing.
        </p>
      ) : null}
      {hostedOperationalPhase === "error" ? (
        <p role="status" data-testid="hosted-operational-failure">
          Decision, Execution, and Saved Scene changes were not saved.
        </p>
      ) : null}
      <ExecutiveContextBar
        context={context}
        onThemeChange={setTheme}
        compact
        onHelp={() => setFloatingKind("wizard")}
        onSelectPeriod={setTimelineLens}
        profile={session}
        managerWorkspace={
          <>
            <NexoraManagerWorkspaceControl
              deploymentMode={deploymentMode}
              session={session}
              authProvider={authProvider}
              authError={authError}
              hostedWorkspaces={hostedWorkspaces}
              hostedWorkspaceStatus={hostedWorkspaceStatus}
              beforeWorkspaceChange={(workspaceId, commit) => {
                if (workspaceId === dataWorkspaceId) {
                  commit();
                  return;
                }
                guardSceneLeave("Switch workspaces? Unsaved layout changes will be lost unless you save them.", commit);
              }}
            />
            <NexoraDeckSelector
              workspaceId={dataWorkspaceId}
              hosted={deploymentMode === "hosted" && isCustomerHostedWorkspaceId(dataWorkspaceId)}
              hostedDeckStatus={hostedDeckStatus}
              openRequest={deckOpenRequest}
              beforeDeckChange={(deckId, commit) => {
                if (deckId === activeDeckId) {
                  commit();
                  return;
                }
                guardSceneLeave("Switch decks? Unsaved layout changes will be lost unless you save them.", commit);
              }}
            />
          </>
        }
      />
      <NexoraManagementWorkflowBar
        active={application.workspace}
        workspaceId={dataWorkspaceId}
        deckId={activeDeckId}
        onSelect={onWorkspaceChange}
        masterDestination={
          application.workspace === "problem"
            ? "problem"
            : activeNav === "Data"
              ? "data"
              : activeNav !== "Home" || sidebarFocus === "goals" || sidebarFocus === "timeline"
                ? null
                : masterDestination
        }
        counts={activeManagementSubject ? {
          problems: formatRelatedRecordAvailability(contextualWorkflow.problems),
          analysis: formatRelatedRecordAvailability(contextualWorkflow.analysis),
          scenarios: formatRelatedRecordAvailability(contextualWorkflow.scenarios),
          decisions: formatRelatedRecordAvailability(contextualWorkflow.decisions),
          execution: formatRelatedRecordAvailability(contextualWorkflow.executionPlans),
        } : undefined}
        onMasterSelect={(destination) => {
          setMasterDestination(destination);
          if (destination === "problem") {
            onWorkspaceChange("problem");
            return;
          }
          if (destination === "data") {
            setSidebarFocus("data");
            onWorkspaceChange("overview");
            onNavSelect("Data");
            return;
          }
          setSidebarFocus("home");
          onNavSelect("Home");
          if (destination === "scenario" || destination === "decision" || destination === "execution") {
            onWorkspaceChange("overview");
            setStagePresentationView(STAGE_PRESENTATION_VIEW);
            return;
          }
          onWorkspaceChange("overview");
          if (destination === "advisor") {
            selectAdvisorTab("Assist");
            setRightPanelChrome((chrome) =>
              chrome.collapsed
                ? updateSceneOrgRightPanelChrome(chrome, { kind: "TOGGLE_COLLAPSE" })
                : chrome,
            );
          }
          if (destination === "analyze") {
            selectAdvisorTab("Assist");
          }
          if (destination === "stage" || destination === "overview" || destination === "analyze") {
            setStagePresentationView(STAGE_PRESENTATION_VIEW);
          }
        }}
      />
      <NexoraManagementContextBar
        companyName={getWorkspaceById(dataWorkspaceId)?.workspaceName ?? null}
        deckName={activeDeckName ?? null}
        subject={activeManagementSubject}
        canGoBack={(managementSubjectSession.boundary === managementSubjectBoundary ? managementSubjectSession.history.length : 0) > 0}
        onBack={() => {
          const history = managementSubjectSession.boundary === managementSubjectBoundary ? managementSubjectSession.history : [];
          const previous = history.at(-1);
          if (!previous) return;
          setInspectedManagementRecord(null);
          setManagementSubjectSession((current) => ({
            boundary: managementSubjectBoundary,
            explicit: previous,
            history: current.history.slice(0, -1),
          }));
          if (previous.entityType === "GOAL" || previous.entityType === "SCENARIO" || previous.entityType === "DECISION" || previous.entityType === "EXECUTION_PLAN") {
            setDomainFocus({ boundary: `${dataWorkspaceId}\0${activeDeckId ?? ""}`, recordId: previous.canonicalId });
          }
        }}
        onClear={() => {
          setInspectedManagementRecord(null);
          setManagementSubjectSession({ boundary: managementSubjectBoundary, explicit: null, history: [] });
        }}
      />

      <div
        data-testid="nexora-executive-main-region"
        style={{
          flex: "1 1 auto",
          display: "flex",
          minHeight: 0,
          position: "relative",
        }}
      >
        <NexoraWorkspaceRegionBoundary
          region="left-management"
          canonicalTargetId={interaction.focusedSubject?.id}
        >
          {stagePresentationActive ? null : <ExecutiveLeftNav
            active={activeNav}
            onSelect={onNavSelect}
            compact
            nmiOpen={nmiPanelOpen}
            onToggleNmi={() => setNmiPanelOpen((open) => !open)}
            focus={activeNav === "Data" ? "data" : activeNav === "Objects" ? "objects" : activeNav === "Settings" ? "settings" : activeNav === "Journal" ? "timeline" : application.workspace === "overview" ? sidebarFocus : null}
            onFocus={(next) => {
              setSidebarFocus(next);
              if (next === "home") {
                onNavSelect("Home");
                onWorkspaceChange("overview");
                setMasterDestination("overview");
                setStagePresentationView(STAGE_PRESENTATION_VIEW);
              } else if (next === "goals") {
                onNavSelect("Home");
                onWorkspaceChange("overview");
                setMasterDestination("overview");
                setStagePresentationView(STAGE_PRESENTATION_VIEW);
              } else if (next === "timeline") {
                onNavSelect("Journal");
                onWorkspaceChange("overview");
                setStagePresentationView(STAGE_PRESENTATION_VIEW);
              }
              else if (next === "data") {
                setMasterDestination("data");
                onNavSelect("Data");
              }
              else if (next === "objects") onNavSelect("Objects");
              else onNavSelect("Settings");
            }}
            objects={deckOrganizationalObjects.map((object) => ({
              canonicalObjectId: object.canonicalObjectId,
              displayName: object.displayName,
            }))}
            selectedObjectId={selectedDataObjectId}
            onSelectObject={(canonicalObjectId) => {
              onNavSelect("Home");
              onWorkspaceChange("overview");
              setMasterDestination("overview");
              onSelectStageDataObject(canonicalObjectId);
              selectManagementSubject("OBJECT", canonicalObjectId);
            }}
            onCreate={(command) => {
              if (command === "company" || command === "project") {
                document.querySelector<HTMLButtonElement>('[data-testid="manager-workspace-identity"]')?.click();
              } else if (command === "goal") {
                setSidebarFocus("goals");
                onNavSelect("Home");
                onWorkspaceChange("overview");
                setStagePresentationView(STAGE_PRESENTATION_VIEW);
              } else if (command === "scenario") {
                onWorkspaceChange("scenario");
                setFloatingKind("scenario-wizard");
              } else if (command === "decision") {
                onWorkspaceChange("decision");
                setFloatingKind("decision-wizard");
              } else if (command === "object") {
                onNavSelect("Objects");
                setFloatingKind("add-object");
              } else if (command === "deck") {
                setDeckOpenRequest((value) => value + 1);
              } else if (command === "import") {
                onNavSelect("Data");
                setFloatingKind("import-csv");
              } else if (command === "problem") {
                onWorkspaceChange("problem");
              }
            }}
          />}

          <NexoraExecutiveQueueOverlay
            placement="left-management"
            visible={nmiPanelOpen}
            entries={stageInteraction.queueEntries ?? []}
            collectionHeaderLabel={stageInteraction.collectionHeader?.label ?? null}
            projectionAnchorId={
              stageInteraction.focusedSubjectId ??
              stageInteraction.selectedSubjectId ??
              null
            }
            mapNodes={nmiLive.overlayMapNodes}
            onSelectCanonicalId={(canonicalId) => {
              const projection = composeNmiStageProjection({
                projectionId: `nmi8:live:${canonicalId}`,
                selectedCanonicalId: canonicalId,
                source: "MANAGEMENT_MAP",
                map: nmiLive.map,
              });
              onSelectSubject(projection.projectionAnchorId);
            }}
            onSelectCategory={onSelectQueueCategory}
          />

          <ExecutiveExplorerDrawer
            kind={sidebarFocus === "goals" ? null : managementExplorerKind}
            title={explorerKind === "journal" ? "Activity" : undefined}
            width={explorerWidth}
            onWidthChange={setExplorerWidth}
            onClose={onExplorerClose}
            presentation="explorer"
          >
            {explorerContent}
          </ExecutiveExplorerDrawer>
        </NexoraWorkspaceRegionBoundary>

        <NexoraWorkspaceRegionBoundary
          region="center-stage"
          canonicalTargetId={interaction.focusedSubject?.id}
        >
          <div
            data-testid="executive-stage-column"
            data-deck-id={activeDeckId ?? ""}
            data-deck-catalog={deckStageCatalogMode}
            data-mvp-stage-column="true"
            style={{
              flex: "1 1 auto",
              display: "flex",
              flexDirection: "column",
              minWidth: 0,
              minHeight: 0,
              transition: `flex-basis ${cockpit.drawerMs} ease`,
            }}
          >
            {goalsDestinationOpen ? (
              <NexoraExecutiveGoalsPanel
                workspaceId={dataWorkspaceId}
                deckId={activeDeckId}
                deckName={activeDeckName ?? null}
                onReturnOverview={() => {
                  setSidebarFocus("home");
                  setMasterDestination("overview");
                  onNavSelect("Home");
                  onWorkspaceChange("overview");
                }}
                onOpenKpi={(canonicalObjectId) => {
                  onNavSelect("Objects");
                  setObjectKpiFocus((current) => ({ canonicalObjectId, request: (current?.request ?? 0) + 1 }));
                }}
                onOpenObject={(canonicalObjectId) => {
                  onNavSelect("Home");
                  onWorkspaceChange("overview");
                  setSidebarFocus("home");
                  onSelectStageDataObject(canonicalObjectId);
                  selectAdvisorTab("Insight");
                }}
                onOpenEvidence={() => selectAdvisorTab("Evidence")}
                selectedGoalId={activeDomainFocus?.recordId ?? null}
                onSelectGoal={(goalId) => {
                  if (!activeDeckId) return;
                  setDomainFocus({
                    boundary: `${dataWorkspaceId}\0${activeDeckId}`,
                    recordId: goalId,
                  });
                  selectManagementSubject("GOAL", goalId);
                }}
              />
            ) : null}
            {application.workspace === "overview" && activeNav === "Home" && sidebarFocus !== "goals" && sidebarFocus !== "timeline" && masterDestination !== "stage" && masterDestination !== "analyze" && masterDestination !== "decision" && masterDestination !== "scenario" && masterDestination !== "execution" && stageView !== MANAGEMENT_MAP_VIEW && stageView !== PERFORMANCE_SOLAR_VIEW && !stagePresentationActive ? (
              <NexoraExecutiveOverviewBand
                workspaceId={dataWorkspaceId}
                deckId={activeDeckId}
                deckName={activeDeckName ?? null}
                managerName={session.authenticated ? session.name : null}
                selectedKpiId={selectedOverviewKpi ? `${selectedOverviewKpi.canonicalObjectId}:${selectedOverviewKpi.kpiId}` : null}
                onSelectKpi={(card) => {
                  setSelectedOverviewKpi(card);
                  onSelectStageDataObject(card.canonicalObjectId);
                  selectAdvisorTab(card.status === "missing-evidence" || card.status === "undetermined" ? "Evidence" : "Insight");
                }}
                onImportData={() => {
                  onNavSelect("Data");
                  setFloatingKind("import-csv");
                }}
                onCreateObject={() => {
                  onNavSelect("Objects");
                  setFloatingKind("add-object");
                }}
                onDefineGoal={() => {
                  setSidebarFocus("goals");
                  onNavSelect("Home");
                  onWorkspaceChange("overview");
                  setStagePresentationView(STAGE_PRESENTATION_VIEW);
                }}
              />
            ) : null}
            {!goalsDestinationOpen && deckStageCatalogMode === "empty" && hiddenDataSourceIds.length === 0 ? (
              <p data-testid="deck-stage-unassigned" style={{ margin: "0.4rem 0.8rem 0", color: cockpit.muted, fontSize: "0.72rem" }}>
                Deck Stage — No objects assigned
              </p>
            ) : null}
            {!goalsDestinationOpen && hiddenDataSourceIds.length > 0 && presentedDataObjectStage.participants.length === 0 ? (
              <p data-testid="deck-stage-data-sources-hidden" style={{ margin: "0.4rem 0.8rem 0", color: cockpit.muted, fontSize: "0.72rem" }}>
                Data sources are hidden.{" "}
                <button
                  type="button"
                  data-testid="nexora-show-hidden-data-sources"
                  onClick={() => {
                    writeStageDataSourceVisibility(dataWorkspaceId, activeDeckId, true);
                    setShowDataSources(true);
                  }}
                  style={{ font: "inherit", color: "inherit", background: "transparent", border: 0, textDecoration: "underline", cursor: "pointer" }}
                >
                  Show Data Sources
                </button>
              </p>
            ) : null}
            {!goalsDestinationOpen && deckStageCatalogMode === "loading" ? (
              <p data-testid="deck-stage-loading" style={{ margin: "0.4rem 0.8rem 0", color: cockpit.muted, fontSize: "0.72rem" }}>
                Deck Stage — Loading workspace data
              </p>
            ) : null}
            {application.workspace === "problem" || goalsDestinationOpen ? null : (
            <NexoraExecutiveFlowContextIndicator
              chain={flowContext.chain}
              workflow={workflowPresentation}
              onSelectLink={onSelectSubject}
              hostOnStage={false}
              collapsed={flowContext.chain.links.length === 0}
              context={
                <NexoraManagementLevelContextNav
                  composition={managementLevelSpatial}
                  selectedCanonicalId={
                    stageInteraction.focusedSubjectId ??
                    stageInteraction.selectedSubjectId ??
                    null
                  }
                  onSelectSubject={onSelectSubject}
                />
              }
            />
            )}
            <div
              data-testid="nexora-cc4-runtime-bridge"
              data-cc4="runtime-control-bridge"
              data-cc4-entry="nexora-cc4-dispatch"
              hidden
              aria-hidden="true"
            />
            {goalsDestinationOpen ? null : <ExecutiveStageFrame
              guidedAttentionCue={
                guidedAttention.presentation?.target === "STAGE"
                  ? guidedAttention.presentation.cue
                  : null
              }
              overlay={
                application.workspace === "problem" ? (
                  <ProblemManagementWorkspace
                    key={`${dataWorkspaceId}:${registeredActiveDeckId ?? ""}:${activeManagementSubject?.canonicalId ?? "all"}`}
                    workspaceId={dataWorkspaceId}
                    deckId={registeredActiveDeckId}
                    relatedProblemIds={activeManagementSubject && activeManagementSubject.entityType !== "PROBLEM" ? contextualWorkflow.relatedProblemIds : null}
                    onAdvisorContext={setProblemAdvisorContext}
                    onAskNexora={onSubmitConversationalUtterance}
                  />
                ) : sidebarFocus === "timeline" ? (
                  <NexoraManagementTimelineView
                    workspaceId={dataWorkspaceId}
                    deckId={activeDeckId}
                    subject={activeManagementSubject}
                    onInspect={(entityType, canonicalId) => {
                      selectManagementSubject(entityType, canonicalId);
                      selectAdvisorTab("Insight");
                    }}
                    onOpenMap={() => {
                      setSidebarFocus("home");
                      setStagePresentationView(MANAGEMENT_MAP_VIEW);
                    }}
                  />
                ) : masterDestination === "analyze" && application.workspace === "overview" ? (
                  <NexoraManagementAnalyzeView
                    workspaceId={dataWorkspaceId}
                    deckId={activeDeckId}
                    subject={activeManagementSubject}
                    workflow={contextualWorkflow}
                    onAskNexora={onSubmitConversationalUtterance}
                    onOpenInvestigation={() => setStagePresentationView(CAUSAL_INVESTIGATION_VIEW)}
                    analysisAnswer={[...conversationalMessages].reverse().find((message) => message.role === "nexora")?.text ?? null}
                  />
                ) : (masterDestination === "decision" || masterDestination === "scenario") && application.workspace === "overview" ? (
                  <NexoraManagementDecisionView
                    workspaceId={dataWorkspaceId}
                    deckId={activeDeckId}
                    subject={activeManagementSubject}
                    onInspect={(id) => {
                      selectManagementSubject(id.startsWith("decision:") ? "DECISION" : id.startsWith("scenario:") ? "SCENARIO" : id.startsWith("goal:") ? "GOAL" : "DECISION", id);
                    }}
                  />
                ) : masterDestination === "execution" && application.workspace === "overview" ? (
                  <NexoraManagementExecutionView
                    workspaceId={dataWorkspaceId}
                    deckId={activeDeckId}
                    subject={activeManagementSubject}
                    onInspect={(id) => selectManagementSubject("EXECUTION_PLAN", id)}
                  />
                ) : null
              }
              stageFooter={application.workspace === "problem" || detailWorkspaceOpen ? null : (
                <NexoraExecutiveStageFooter
                  sceneName={activeSavedScene?.name ?? null}
                  sceneModified={sceneModified}
                  sceneSaved={sceneSavedNotice && !sceneModified}
                />
              )}
              stageHeader={application.workspace === "problem" ? null : (
                <>
                  <NexoraStageIntelligenceNav
                    stageView={stageView}
                    onSelect={setStagePresentationView}
                  />
                  <NexoraStageExecutiveToolbar
                    layout={stageLayout}
                    onLayout={(layout) => {
                      setStageLayout(layout);
                      if (layout === "solar") {
                        setStagePresentationView(ORGANIZATIONAL_SOLAR_VIEW);
                        return;
                      }
                      if (layout === "manual") return;
                      setStagePresentationView(STAGE_PRESENTATION_VIEW);
                      const ids = presentedDataObjectStage.participants.map((participant) => participant.dataObject.id);
                      const positions = projectExecutiveStageVisualLayout({
                        objectIds: ids,
                        layout,
                        selectedObjectId: selectedDataObjectId,
                        relationships: deckRelationshipGraph?.relationships ?? [],
                      });
                      for (const [id, point] of Object.entries(positions)) {
                        placeStageObject(id, point.x, point.y);
                      }
                    }}
                    focusActive={stageFocusActive}
                    canFocus={selectedDataObjectId != null}
                    onFocus={() => setStageFocusActive(true)}
                    onExitFocus={() => setStageFocusActive(false)}
                    presentationActive={stagePresentationActive}
                    onTogglePresentation={() => {
                      setStagePresentationActive((active) => {
                        const next = !active;
                        if (next && document.documentElement.requestFullscreen) {
                          void document.documentElement.requestFullscreen().catch(() => undefined);
                        } else if (!next && document.fullscreenElement) {
                          void document.exitFullscreen().catch(() => undefined);
                        }
                        return next;
                      });
                    }}
                    searchQuery={stageSearchQuery}
                    onSearchQuery={setStageSearchQuery}
                    filter={stageObjectFilter}
                    onFilter={setStageObjectFilter}
                  />
                  <div
                    ref={setOnStageSlot}
                    id="nexora-process-on-stage-slot"
                    data-testid="nexora-process-on-stage-slot"
                    style={{ flex: "0 0 auto", position: "relative", minWidth: 0 }}
                  />
                  <div
                    data-testid="nexora-stage-scene-tools"
                    data-nexora-region="scene-management"
                    style={{
                      marginLeft: "auto",
                      display: "flex",
                      flex: "1 1 auto",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      gap: "0.4rem",
                      minWidth: 0,
                    }}
                  >
                  <NexoraSavedSceneCollectionAccess
                    scenes={managerSavedScenes}
                    conflictMessage={savedSceneConflict}
                    onReviewLatestScene={() => {
                      setSavedSceneConflict(null);
                      setSavedSceneReload((value) => value + 1);
                    }}
                    activeSceneId={activeSavedSceneId}
                    sceneModified={sceneModified}
                    sceneSaved={sceneSavedNotice && !sceneModified}
                    leavePrompt={leavePrompt ? {
                      title: leavePrompt.title,
                      onSave: async () => {
                        const result = await saveActiveScene();
                        if (!result.persisted) return result;
                        if (leavePrompt.afterSave === "continue") leavePrompt.commit();
                        setLeavePrompt(null);
                        return result;
                      },
                      onDiscard: () => {
                        leavePrompt.commit();
                        setLeavePrompt(null);
                      },
                      onCancel: () => setLeavePrompt(null),
                    } : null}
                    onOpenScene={(scene) => {
                      guardSceneLeave(`Open ${scene.name}? Unsaved layout changes will be lost unless you save them.`, () => {
                        explicitSceneRequestRef.current = true;
                        setSceneSavedNotice(false);
                        void applyWorkspacePresentationAction(
                          {
                            action: "OPEN_SCENE",
                            sceneName: scene.name,
                            sceneId: scene.sceneId,
                            useCurrentReferent: false,
                          },
                          null,
                        );
                      });
                    }}
                    onSaveActive={saveActiveScene}
                    onRestoreLayout={() => {
                      if (!activeSavedScene) return;
                      guardSceneLeave(
                        "Restore the saved layout? Unsaved position changes will be lost unless you save them.",
                        () => {
                          setSceneSavedNotice(false);
                          void applyWorkspacePresentationAction({
                            action: "OPEN_SCENE",
                            sceneName: activeSavedScene.name,
                            sceneId: activeSavedScene.sceneId,
                            useCurrentReferent: false,
                          }, null);
                        },
                        "stay",
                      );
                    }}
                    onSaveScene={async (sceneName) => {
                      if (workspaceMutationsBlocked(dataWorkspaceId)) {
                        return {
                          persisted: false as const,
                          reason: "This workspace is not accepting changes, so the scene was not saved.",
                        };
                      }
                      sceneSaveOutcomeRef.current = null;
                      try {
                        await applyWorkspacePresentationAction(
                          {
                            action: "SAVE_SCENE",
                            sceneName,
                            useCurrentReferent: true,
                          },
                          null,
                        );
                      } catch {
                        return {
                          persisted: false as const,
                          reason: "The scene could not be saved. Your name is unchanged. Try again.",
                        };
                      }
                      const result = sceneSaveOutcomeRef.current ?? {
                        persisted: false as const,
                        reason: "The scene could not be saved. Your name is unchanged. Try again.",
                      };
                      if (result.persisted) setSceneSavedNotice(true);
                      return result;
                    }}
                    onMakeDefaultScene={(sceneId) => {
                      void applyWorkspacePresentationAction(
                        {
                          action: "MAKE_DEFAULT_SCENE",
                          sceneName: null,
                          sceneId,
                          useCurrentReferent: false,
                        },
                        null,
                      );
                    }}
                    onRenameScene={(sceneId, name) =>
                      commitHostedOrLocalSceneMutation({ kind: "rename", sceneId, name })
                    }
                    onDeleteScene={(sceneId) =>
                      commitHostedOrLocalSceneMutation({ kind: "delete", sceneId })
                    }
                  />
                  <div
                    ref={setNavigationSlot}
                    id="nexora-stage-navigation-slot"
                    data-testid="nexora-stage-navigation-slot"
                    data-stage-menu="navigation"
                    style={{
                      flex: "0 1 auto",
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      gap: "0.4rem",
                      minWidth: 0,
                    }}
                  />
                  </div>
                  {managerDecksEligible && activeDeckId != null && !stagePresentationActive ? (
                    <div style={{ display: "contents" }}>
                    <NexoraDecisionGoalStageCard
                      key={`${dataWorkspaceId}:${activeDeckId}`}
                      workspaceId={dataWorkspaceId}
                      deckId={activeDeckId}
                      onOpenObject={(canonicalObjectId) => {
                        setObjectKpiFocus((current) => ({ canonicalObjectId, request: (current?.request ?? 0) + 1 }));
                        setActiveNav("Objects");
                      }}
                      onOpenEvidence={(datasetId) => {
                        setDataRailSelectedSourceId(datasetId);
                        setActiveNav("Data");
                      }}
                      onAskNexora={onSubmitConversationalUtterance}
                    />
                    </div>
                  ) : null}
                </>
              )}
              stageControls={
                <>
                  {dataObjectStage.participants.some((entry) => entry.dataObject.id === selectedDataObjectId) ? (
                    <span data-testid="nexora-stage-spatial-nudge" style={{ display: "none", gap: "0.25rem" }}>
                      {([
                        ["up", 0, SCENE_ORG_STAGE_NUDGE_STEP],
                        ["down", 0, -SCENE_ORG_STAGE_NUDGE_STEP],
                        ["left", -SCENE_ORG_STAGE_NUDGE_STEP, 0],
                        ["right", SCENE_ORG_STAGE_NUDGE_STEP, 0],
                      ] as const).map(([name, dx, dy]) => (
                        <button
                          key={name}
                          type="button"
                          data-testid={`nexora-stage-nudge-${name}`}
                          onClick={() => {
                            const selected = dataObjectStage.participants.find(
                              (entry) => entry.dataObject.id === selectedDataObjectId,
                            );
                            if (!selected) return;
                            const [x, y] = selected.presentation.targetPosition;
                            placeStageObject(selected.dataObject.id, x + dx, y + dy);
                          }}
                        >
                          {name}
                        </button>
                      ))}
                    </span>
                  ) : null}
                  {solarLayout ? (
                    <span data-testid="nexora-solar-notice" style={{ fontSize: 11, maxWidth: "16rem" }}>
                      {solarLayout.notice}
                    </span>
                  ) : null}
                  {managerDecksEligible && activeDeckId != null && stageView === DECISION_SOLAR_VIEW ? (
                    <div
                      data-testid="nexora-decision-records-drawer"
                      role="dialog"
                      aria-label="Decision records"
                      style={{
                        pointerEvents: "auto",
                        width: "min(26rem, calc(100vw - 2rem))",
                        maxHeight: "min(70vh, 34rem)",
                        overflow: "auto",
                        padding: "1rem 1.05rem 1.1rem",
                        marginTop: "0.35rem",
                        borderRadius: "0.55rem",
                        background: "var(--nx-bg-elevated)",
                        border: `1px solid ${cockpit.border}`,
                        boxShadow: "var(--nx-popover-shadow, 0 12px 28px rgba(2,6,23,0.28))",
                        zIndex: 74,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.65rem" }}>
                        <strong style={{ color: cockpit.text }}>Decision records</strong>
                        <button
                          type="button"
                          data-testid="nexora-decision-records-close"
                          onClick={() => setStagePresentationView(STAGE_PRESENTATION_VIEW)}
                          style={{ border: `1px solid ${cockpit.border}`, background: "transparent", color: cockpit.text, borderRadius: 8, padding: "0.25rem 0.55rem", cursor: "pointer" }}
                        >
                          Close
                        </button>
                      </div>
                      <NexoraDecisionDomainControls
                        workspaceId={dataWorkspaceId}
                        deckId={activeDeckId}
                        focusRecordId={activeDomainFocus?.recordId ?? null}
                        csvImportVersion={csvImportStoreVersion}
                        onInspect={setSelectedDataObjectId}
                      />
                    </div>
                  ) : null}
                  <div hidden>
                  <NexoraStageDataControl open={detailWorkspaceOpen} attention={false} guidedAttentionCue={
                    guidedAttention.presentation?.target === "DATA_ENTRY"
                      ? guidedAttention.presentation.cue
                      : null
                  } onToggle={() => setActiveNav(explorerKind === "data" ? "Home" : "Data")} />
                  </div>
                  <div hidden>
                  <NexoraWorkspaceDialMount
                    activeWorkspace={application.workspace}
                    onWorkspaceChange={onWorkspaceChange}
                  />
                  </div>
                </>
              }
            >
              <div style={{ display: stageView === CAUSAL_INVESTIGATION_VIEW || stageView === MANAGEMENT_MAP_VIEW || stageView === PERFORMANCE_SOLAR_VIEW ? "none" : "contents" }}>
              <NexoraStageMount
                menuSlots={{ onStage: onStageSlot, navigation: navigationSlot }}
                liveFoundation={liveStageFoundation}
              workspaceLabel={workspaceLabel}
              interaction={stageInteraction}
              managementLevelSpatial={managementLevelSpatial}
              environment={environmentVisual}
              presentationViewModel={presentationViewModel}
              advisorBridge={advisorBridge}
              stageSurfaceActive={!detailWorkspaceOpen && application.workspace !== "problem"}
              onSelectSubject={onSelectSubject}
              onStepBack={onStepBack}
              onStepForward={onStepForward}
              onNavigateTrailIndex={onNavigateTrailIndex}
              onOverview={onOverview}
              onPresentationStateChange={onPresentationStateChange}
              onPresentationAction={onPresentationAction}
              iconicObjects={theatreIconicObjects}
              visualPresentations={visualPresentations}
              visualGrammarVersion={theatreProjection.visualGrammar.grammarVersion}
              visualClaimCount={theatreProjection.visualGrammar.claims.length}
              warRoomAtmosphere={theatreProjection.warRoomAtmosphere}
              dataObjectStage={visibleExecutiveStage}
              showDataSources={showDataSources}
              hiddenDataSourceCount={hiddenDataSourceIds.length}
              onShowDataSourcesChange={managerDecksEligible ? (visible) => {
                writeStageDataSourceVisibility(dataWorkspaceId, activeDeckId, visible);
                setShowDataSources(visible);
              } : undefined}
              onSelectDataObject={onSelectStageDataObject}
              onRepositionDataObject={stageView === STAGE_PRESENTATION_VIEW
                ? (id, position) => placeStageObject(id, position.x, position.y)
                : undefined}
              spatialEpoch={spatialEpoch}
              solarLayout={solarLayout}
              decisionSolarLayout={stageView === DECISION_SOLAR_VIEW ? decisionSolar : null}
              relationshipInspection={relationshipInspection}
              topologyInspection={managerDecksEligible ? {
                analysis: topologyAnalysis,
                selectedType: selectedTopology,
                selectedHierarchy: selectedTopologyHierarchy,
                revalidation: topologyRevalidation,
                onSelect: selectTopologyPresentation,
                onClear: () => setStagePresentationView(STAGE_PRESENTATION_VIEW),
              } : null}
              impactAnalysis={stageView === DECISION_SOLAR_VIEW ? impactAnalysis : null}
              onAnalyzeImpact={(decisionId) => setImpactRequest({ decisionId, depth: 1 })}
              onIncreaseImpactDepth={() => setImpactRequest((current) => current ? { ...current, depth: Math.min(3, current.depth + 1) } : current)}
              onRemoveDataObjectFromStage={onRemoveDataObjectFromStage}
              onOpenDataRail={(sourceId) => {
                if (sourceId) setDataRailSelectedSourceId(sourceId);
                setActiveNav("Data");
              }}
              onViewObjectKpis={(canonicalObjectId) => {
                setObjectKpiFocus((current) => ({ canonicalObjectId, request: (current?.request ?? 0) + 1 }));
                setActiveNav("Objects");
              }}
              onAskDataObject={onSubmitConversationalUtterance}
              backGuidedAttentionCue={
                guidedAttention.presentation?.target === "BACK_CONTROL"
                  ? guidedAttention.presentation.cue
                  : null
              }
              sceneIntentKind={theatreProjection.sceneIntent.intentKind}
              sceneScriptId={theatreProjection.sceneScript.scriptId}
              theatreComposition={theatreProjection}
              requestedVisual={visualView.view}
              paretoPresentation={paretoPresentation}
              analyticalChartPresentation={analyticalChartPresentation}
              paretoWorkspaceId={dataWorkspaceId}
              paretoDeckId={activeDeckId}
              onDismissVisual={() => {
                setVisualView(emptyNexoraVisualViewRuntime());
                setVisualizationRoute(null);
                setParetoPresentation(null);
                setAnalyticalChartPresentation(null);
              }}
              objectInvestigation={theatreProjection.objectInvestigation}
              investigationVisible={
                theatreProjection.objectInvestigation != null &&
                theatreProjection.objectInvestigation.objectId !== investigationDismissedId
              }
              onInvestigationLevelChange={setInvestigationLevel}
              onCloseInvestigation={() => {
                setInvestigationDismissedId(
                  theatreProjection.objectInvestigation?.objectId ?? null,
                );
              }}
              onAskInvestigationQuestion={onSubmitConversationalUtterance}
              onOpenInvestigationInRight={onOpenInvestigationInRight}
              decisionComparison={theatreProjection.decisionComparison}
              onComparisonLevelChange={setComparisonLevel}
              onReviewDecision={() => {
                setProposedCandidateId(
                  theatreProjection.decisionComparison?.activeCandidateId ??
                    interaction.focusedSubject?.id ??
                    null,
                );
                setDecisionReviewOpen(true);
              }}
              decisionCommitment={theatreProjection.decisionCommitment}
              onCancelDecisionReview={() => setDecisionReviewOpen(false)}
              onChangeDecisionCandidate={(candidateId) => {
                setProposedCandidateId(candidateId);
                setDecisionReviewOpen(true);
                onSelectSubject(candidateId);
              }}
              onCommitDecision={() => {
                const label = theatreProjection.decisionCommitment?.candidateLabel;
                if (label) void onSubmitConversationalUtterance(`Approve ${label}`);
              }}
              executionReadiness={theatreProjection.executionReadiness}
              liveExecution={theatreProjection.liveExecution}
              outcomeObservation={theatreProjection.outcomeObservation}
              learningReassessment={theatreProjection.learningReassessment}
              onRequestStartExecution={() => {
                void onSubmitConversationalUtterance("Start it.");
              }}
              onShowDecisionHistory={() => {
                void onSubmitConversationalUtterance("compare the alternatives again");
              }}
              />
              </div>
              {stageView === CAUSAL_INVESTIGATION_VIEW ? (
                <NexoraCausalInvestigationView
                  workspaceId={dataWorkspaceId}
                  deckId={managerDecksEligible ? activeDeckId : null}
                  committedDatasets={stageCommittedDatasets}
                  selectedProblemId={activeManagementSubject?.entityType === "PROBLEM" ? activeManagementSubject.canonicalId : problemAdvisorContext?.selected?.id ?? null}
                  onInspectObject={setSelectedDataObjectId}
                  onOpenDecision={() => setStagePresentationView(DECISION_SOLAR_VIEW)}
                />
              ) : null}
              {stageView === MANAGEMENT_MAP_VIEW ? (
                <NexoraManagementMapView
                  workspaceId={dataWorkspaceId}
                  deckId={activeDeckId}
                  subject={activeManagementSubject}
                  onInspect={(entityType, canonicalId) => {
                    setInspectedManagementRecord({ boundary: managementSubjectBoundary, entityType, canonicalId });
                    selectAdvisorTab("Insight");
                  }}
                  onFocus={(entityType, canonicalId) => {
                    if (entityType === "OBJECT" || entityType === "GOAL" || entityType === "INDICATOR_ASSIGNMENT" || entityType === "PROBLEM" || entityType === "INVESTIGATION" || entityType === "ANALYSIS" || entityType === "SCENARIO" || entityType === "DECISION" || entityType === "EXECUTION_PLAN" || entityType === "ACTION" || entityType === "RESULT") {
                      selectManagementSubject(entityType, canonicalId);
                    }
                  }}
                />
              ) : null}
              {stageView === PERFORMANCE_SOLAR_VIEW ? (
                <NexoraPerformanceSolarView
                  workspaceId={dataWorkspaceId}
                  deckId={activeDeckId}
                  subject={activeManagementSubject}
                  onSelectIndicator={(assignmentId, canonicalObjectId, kpiId) => {
                    setSelectedDataObjectId(canonicalObjectId);
                    setSelectedOverviewKpi((current) => current && current.kpiId === kpiId && current.canonicalObjectId === canonicalObjectId ? current : current);
                    selectManagementSubject("INDICATOR_ASSIGNMENT", assignmentId);
                  }}
                />
              ) : null}
            </ExecutiveStageFrame>}

            {application.workspace === "problem" || goalsDestinationOpen ? null : (
            <ExecutiveTimelineDock
              lens={timelineLens}
              packs={timelinePacks}
              selectedPackId={selectedPackId}
              onSelectLens={setTimelineLens}
              onSelectPack={onSelectTimelinePack}
              defaultCollapsed
              emptyLabel="No supported history yet"
              periodNote={
                managerHistory.chronological.length === 0 &&
                (managerHistory.unplaced.length > 0 || managerHistory.outsidePeriodCount > 0)
                  ? "No supported history in this period"
                  : null
              }
              historySubjectId={canonicalHistorySubjectId}
              historySource="canonical-projection"
              chronologicalCount={managerHistory.chronological.length}
              unplacedCount={managerHistory.unplaced.length}
            />
            )}
          </div>
        </NexoraWorkspaceRegionBoundary>

        <NexoraWorkspaceRegionBoundary
          region="right-context"
          canonicalTargetId={interaction.focusedSubject?.id}
          referentId={advisorBridge.advisorSubjectId}
        >
          {stagePresentationActive ? null : <NexoraAdvisorInsightRegion
            tab={advisorTab}
            onTabChange={selectAdvisorTab}
            panelChrome={rightPanelChrome}
            onPanelChromeChange={setRightPanelChrome}
            packageTabSession={packageTabSession}
            onSelectPackageTab={(tabId) =>
              setPackageTabSession((session) =>
                activateSceneOrgRightPackageTab(session, tabId),
              )
            }
            onClosePackageTab={(tabId) =>
              setPackageTabSession((session) =>
                closeSceneOrgRightPackageTab(session, tabId),
              )
            }
            theatreComposition={theatreProjection}
            investigationLevel={investigationLevel}
            onInvestigationLevelChange={setInvestigationLevel}
            onAskObjectCard={onSubmitConversationalUtterance}
            learningWorkspaceId={dataWorkspaceId}
            managementSurface={advisorManagementSurface}
            selectedKpi={selectedOverviewKpi}
            selectedObjectId={selectedDataObjectId ?? advisorObjectId}
            executiveManagementSubject={panelManagementSubject}
            onSelectManagementRecord={selectManagementSubject}
            onOpenData={() => onNavSelect("Data")}
            onManagementAction={(action) => {
              if (action.id === "open-object" || action.id === "review-kpis") {
                if (action.recordId) {
                  setObjectKpiFocus((current) => ({ canonicalObjectId: action.recordId as string, request: (current?.request ?? 0) + 1 }));
                }
                setActiveNav("Objects");
                return;
              }
              if (action.id === "open-data") {
                if (action.recordId) setDataRailSelectedSourceId(action.recordId);
                setActiveNav("Data");
                return;
              }
              if (action.id === "open-goals") {
                setSidebarFocus("goals");
                setActiveNav("Home");
                onWorkspaceChange("overview");
                setStagePresentationView(STAGE_PRESENTATION_VIEW);
                return;
              }
              if (action.id === "open-problems") onWorkspaceChange("problem");
              if (action.id === "open-objects") setActiveNav("Objects");
            }}
            managementScope={advisorManagementScope}
            productFixturesPermitted={permitProductFixtures}
            advisorBridge={advisorBridge}
            stageCatalogObjects={
              !workspaceAuthorityReady
                ? unresolvedWorkspaceAdvisorCatalog
                : dataRealityExperience.catalog.objects
            }
            presentationViewModel={presentationViewModel}
            focusedSubject={advisorFocusedSubject}
            selectedSubject={interaction.selectedSubject}
            experienceContext={experienceContext}
            onIntelligenceAction={onIntelligenceAction}
            onExecuteNextBestAction={onExecuteNextBestAction}
            onSelectBriefOption={onSelectBriefOption}
            advisorRealityBinding={dataRealityAdvisorExperience.advisorBinding}
            validatedDataSource={dataRealityExperience.usesActiveDataSource}
            sourceIntelligenceContext={sourceAdvisorContext}
            onReturnToDataSource={() => setActiveNav("Data")}
            onProactiveInvestigate={onProactiveInvestigate}
            onProactiveViewOnStage={onViewSourceOnStage}
            conversationalMessages={conversationalMessages}
            conversationalProcessing={conversationalProcessing}
            conversationalContextLabel={
              conversationalLastTrace?.experienceCompactContext ||
              interaction.focusedSubject?.label ||
              interaction.selectedSubject?.label ||
              null
            }
            conversationalLastTrace={conversationalLastTrace}
            onSubmitConversationalUtterance={onSubmitConversationalUtterance}
            onConversationalAdvisorGroundingChange={
              onConversationalAdvisorGroundingChange
            }
            onBeginDailyPreparation={onBeginDailyPreparation}
            onBeginMeetingPreparation={onBeginMeetingPreparation}
            flowDecisions={flowDomain.decisions}
            flowExecutions={flowDomain.executions}
            decisionRuntime={decisionRuntime.adapter}
          />}
        </NexoraWorkspaceRegionBoundary>

        <NexoraDetailWorkspaceBoundary
          target={detailWorkspaceTarget}
          open={detailWorkspaceOpen}
          connectionsAvailable
          configurationAvailable={detailConfigurationAvailable}
          onClose={onExplorerClose}
          reserveRight={rightPanelChrome.collapsed ? 52 : rightPanelChrome.width}
        >
          {dataDetailContent}
        </NexoraDetailWorkspaceBoundary>
      </div>

      <ExecutiveStatusBar
        connected={false}
        autoSave={true}
        syncLabel="Local"
        version={`Nexora · ${nexoraExecutiveShellVersion}`}
        notificationCount={0}
        onHelp={() => setFloatingKind("wizard")}
        managerHidden
      />

      <div
        data-testid="nexora-floating-panel-host"
        data-open={floatingKind != null ? "true" : "false"}
      >
        <ExecutiveFloatingPanel
          kind={floatingKind}
          title={floatingTitle}
          onClose={onFloatingClose}
        >
          {floatingKind != null ? (
            <NexoraFlowFloatingContent
              kind={floatingKind}
              flowContext={flowContext}
              flowState={flowDomain}
              actions={presentationViewModel.availableActions}
              actionMessage={flowDomain.lastActionMessage}
              actionError={flowDomain.lastError}
              pendingActionId={flowDomain.pendingActionId}
              onAction={onPresentationAction}
              onSelectSubject={onSelectSubject}
            />
          ) : (
            <div
              data-testid="nexora-floating-panel-content"
              style={{ padding: "1rem" }}
            >
              <ExecutiveEmptyState
                title="Floating Panel"
                body="Scenario, Decision, Object, and Data overlays mount through this host without leaving the Executive Environment."
                actionHint={nexoraExecutiveShellIdentity}
              />
            </div>
          )}
        </ExecutiveFloatingPanel>
      </div>
    </div>
  );
}
