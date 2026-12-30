"use client";

import { useState, useSyncExternalStore } from "react";
import { cockpit } from "../exs1/shell/executiveCockpitTheme";
import {
  formatRelatedRecordAvailability,
  type ContextualWorkflowProjection,
  type ExecutiveManagementSubject,
} from "@/app/lib/scene-org/executiveManagementSubject";
import { executeNexoFamilyAnalyticalPath } from "@/app/lib/nexo-family/nexoFamilyAnalyticalPath";
import { resolveManagementContext } from "@/app/lib/scene-org/managementContextResolution";
import {
  listManagementAnalyses,
  managementAnalysisRevision,
  readPendingCompletedAnalysis,
  saveManagementAnalysis,
  subscribeManagementAnalyses,
} from "@/app/lib/scene-org/canonicalManagementAnalysis";
import { persistHostedBusinessIfRequired } from "@/app/lib/workspace-auth/hostedBusinessClient";
import { coordinateWorkspaceMutation } from "@/app/lib/workspace/workspaceAuthorityFence";

type Props = {
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly subject: ExecutiveManagementSubject | null;
  readonly workflow: ContextualWorkflowProjection;
  readonly onAskNexora: (question: string) => void;
  readonly onOpenInvestigation: () => void;
  readonly analysisAnswer?: string | null;
};

const QUESTIONS = Object.freeze([
  "Why is this Goal below its target?",
  "Which product contributes most to late deliveries?",
  "How has this Indicator changed over time?",
  "Which operational activities require attention?",
]);

export function NexoraManagementAnalyzeView({
  workspaceId,
  deckId,
  subject,
  workflow,
  onAskNexora,
  onOpenInvestigation,
  analysisAnswer = null,
}: Props) {
  useSyncExternalStore(subscribeManagementAnalyses, managementAnalysisRevision, () => 0);
  const [lastQuestion, setLastQuestion] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const saved = deckId ? listManagementAnalyses(workspaceId, deckId) : [];

  const save = () => {
    if (!deckId) {
      setSaveMessage("Select a Deck before saving an Analysis.");
      return;
    }
    void coordinateWorkspaceMutation({ workspaceId }, async () => {
      const pending = readPendingCompletedAnalysis();
      const question = lastQuestion ?? pending?.businessQuestion ?? "Which product contributes most to late deliveries?";
      const context = subject
        ? resolveManagementContext({
          entityType: subject.entityType,
          canonicalId: subject.canonicalId,
          workspaceId,
          deckId,
        })
        : null;
      const result = pending ?? executeNexoFamilyAnalyticalPath({
        workspaceId,
        utterance: question,
        deckId,
        canonicalObjectId: context?.objects[0]?.canonicalId ?? (subject?.entityType === "OBJECT" ? subject.canonicalId : null),
        dataObjectId: null,
      });
      if (!result || result.status !== "SUCCESS") {
        setSaveMessage("A completed analytical calculation is required before Save Analysis.");
        return;
      }
      const written = saveManagementAnalysis({
        workspaceId,
        deckId,
        result,
        title: question,
        subjectType: subject?.entityType ?? null,
        subjectId: subject?.canonicalId ?? null,
        investigationId: context?.investigations[0]?.canonicalId ?? null,
        problemId: context?.problems[0]?.canonicalId ?? null,
        goalId: context?.goals[0]?.canonicalId ?? (subject?.entityType === "GOAL" ? subject.canonicalId : null),
        canonicalObjectId: context?.objects[0]?.canonicalId ?? result.objectId,
        assignmentId: context?.indicatorAssignments[0]?.canonicalId ?? null,
      });
      if (!written.ok) {
        setSaveMessage(written.reason);
        return;
      }
      const persisted = await persistHostedBusinessIfRequired(workspaceId);
      setSaveMessage(persisted.ok ? `Saved Analysis ${written.value.analysisId}. Saving does not approve a Decision.` : "Analysis saved locally. Hosted persistence did not complete.");
    }).catch(() => setSaveMessage("Analysis could not be saved."));
  };

  return (
    <section data-testid="nexora-management-analyze" style={{ position: "absolute", inset: 0, zIndex: 2, padding: "1rem 1.1rem", color: cockpit.text, pointerEvents: "auto", background: cockpit.stageBg, overflow: "auto" }}>
      <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Analyze</h2>
      <p style={{ margin: "8px 0 0", fontSize: 14, color: cockpit.textSoft }}>
        {subject
          ? `Investigate ${subject.label}. Ask a management question. Nexora uses available evidence and supported methods.`
          : "Select a management subject to investigate related records."}
      </p>
      <p data-testid="nexora-management-analyze-investigations" style={{ margin: "10px 0 0", fontSize: 13, color: cockpit.muted }}>
        Investigations and Analysis: {formatRelatedRecordAvailability(workflow.analysis)}
      </p>
      <button
        type="button"
        data-testid="nexora-management-analyze-open-investigation"
        onClick={onOpenInvestigation}
        style={{ marginTop: 10, border: `1px solid ${cockpit.border}`, background: "transparent", color: cockpit.text, borderRadius: 8, padding: "0.35rem 0.7rem", cursor: "pointer" }}
      >
        Open NexoCause
      </button>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 12 }}>
        {QUESTIONS.map((question) => (
          <button
            key={question}
            type="button"
            data-testid="nexora-management-analyze-question"
            onClick={() => {
              setLastQuestion(question);
              onAskNexora(question);
            }}
            style={{ textAlign: "left", border: `1px solid ${cockpit.border}`, background: "transparent", color: cockpit.text, borderRadius: 8, padding: "0.4rem 0.65rem", cursor: "pointer" }}
          >
            {question}
          </button>
        ))}
      </div>
      {analysisAnswer ? (
        <p data-testid="nexora-management-analyze-result" style={{ margin: "12px 0 0", fontSize: 13, color: cockpit.text }}>
          {analysisAnswer}
        </p>
      ) : (
        <p data-testid="nexora-management-analyze-result-empty" style={{ margin: "12px 0 0", fontSize: 12, color: cockpit.muted }}>
          Ask a management question to calculate a result from confirmed evidence.
        </p>
      )}
      <button
        type="button"
        data-testid="nexora-management-analyze-save"
        onClick={save}
        style={{ marginTop: 12, border: `1px solid ${cockpit.border}`, background: "transparent", color: cockpit.text, borderRadius: 8, padding: "0.35rem 0.7rem", cursor: "pointer" }}
      >
        Save Analysis
      </button>
      {saveMessage ? <p data-testid="nexora-management-analyze-save-message" style={{ margin: "8px 0 0", fontSize: 12 }}>{saveMessage}</p> : null}
      <div data-testid="nexora-management-analyze-saved" style={{ marginTop: 12 }}>
        {saved.length === 0 ? (
          <p style={{ margin: 0, fontSize: 12, color: cockpit.muted }}>No saved Analysis is stored for this Deck.</p>
        ) : saved.map((analysis) => (
          <p key={analysis.analysisId} data-testid={`nexora-management-analysis-${analysis.analysisId}`} style={{ margin: "6px 0 0", fontSize: 13 }}>
            {analysis.title} · {analysis.method} · {analysis.interpretation}
          </p>
        ))}
      </div>
      <p style={{ margin: "12px 0 0", fontSize: 12, color: cockpit.muted }}>
        Descriptive analysis does not establish confirmed causation. Saving an Analysis does not approve a Scenario or Decision.
      </p>
    </section>
  );
}
