import type { Severity } from "@/types";
import type { RescueTeam } from "@/types/rescue";

export const AI_DISCLAIMER = "AI Recommendation — Human Authority Makes Final Decision";

export type DuplicateMatch = {
  id: string;
  title: string;
  score: number;
  source: "disaster" | "report";
};

export type ReportInsights = {
  reportId: string;
  currentSeverity: Severity;
  suggestedSeverity: Severity;
  severityAgrees: boolean;
  priorityScore: number;
  summary: string;
  possibleDuplicates: DuplicateMatch[];
  disclaimer: string;
};

export type RescueMatch = {
  team: RescueTeam;
  score: number;
  reasons: string[];
};

export type RescueMatchResult = {
  disasterId: string;
  matches: RescueMatch[];
  disclaimer: string;
};
