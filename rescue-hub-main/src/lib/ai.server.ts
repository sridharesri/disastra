import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Severity } from "@/types";
import type { RescueTeam } from "@/types/rescue";
import type { DisasterReport } from "@/types/workspace";
import { AI_DISCLAIMER, type DuplicateMatch, type ReportInsights, type RescueMatch } from "@/types/ai";

type Client = SupabaseClient<Database>;

/**
 * This is a deterministic, rule-based scoring engine — not a call to an LLM.
 * It is written as an isolated module so a real model call (via the AI
 * gateway) can be swapped in behind the same function signatures later
 * without touching any callers. Every recommendation is advisory only:
 * nothing here writes to the database or changes any record's state.
 */

const CRITICAL_TERMS = [
  "trapped",
  "collapse",
  "collapsed",
  "casualties",
  "dead",
  "deaths",
  "fatal",
  "explosion",
  "breach",
  "drowning",
  "toxic",
  "stampede",
  "buried",
];
const HIGH_TERMS = [
  "severe",
  "major",
  "injured",
  "injuries",
  "evacuat",
  "spreading",
  "damaged",
  "blocked",
  "cut off",
  "emergency",
  "rupture",
  "exclusion zone",
];
const MODERATE_TERMS = ["moderate", "minor damage", "advisory", "precaution", "waterlogg", "disruption"];

function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

function countMatches(text: string, terms: string[]): number {
  const lower = text.toLowerCase();
  return terms.reduce((count, term) => (lower.includes(term) ? count + 1 : count), 0);
}

function jaccard(a: string[], b: string[]): number {
  const setA = new Set(a);
  const setB = new Set(b);
  const intersection = [...setA].filter((token) => setB.has(token)).length;
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

export function suggestSeverity(title: string, description: string, affectedEstimate: number): Severity {
  const text = `${title} ${description}`;
  if (countMatches(text, CRITICAL_TERMS) > 0 || affectedEstimate >= 50_000) return "CRITICAL";
  if (countMatches(text, HIGH_TERMS) > 0 || affectedEstimate >= 5_000) return "HIGH";
  if (countMatches(text, MODERATE_TERMS) > 0 || affectedEstimate >= 500) return "MODERATE";
  return "LOW";
}

const SEVERITY_WEIGHT: Record<Severity, number> = { CRITICAL: 40, HIGH: 28, MODERATE: 16, LOW: 6 };

export function computePriorityScore(input: {
  severity: Severity;
  affectedEstimate: number;
  title: string;
  description: string;
}): number {
  const text = `${input.title} ${input.description}`;
  const urgencyHits = countMatches(text, [...CRITICAL_TERMS, ...HIGH_TERMS]);
  const scale = Math.min(35, Math.round(Math.log10(Math.max(input.affectedEstimate, 1) + 1) * 10));
  const score = SEVERITY_WEIGHT[input.severity] + scale + Math.min(25, urgencyHits * 6);
  return Math.max(1, Math.min(100, Math.round(score)));
}

export function summarizeReport(
  title: string,
  description: string,
  area: string,
  affectedEstimate: number,
): string {
  const firstSentence = description.split(/(?<=[.!?])\s+/)[0]?.trim() || description.trim();
  const trimmed = firstSentence.length > 180 ? `${firstSentence.slice(0, 177)}…` : firstSentence;
  return `${title} in ${area}. ${trimmed} Approx. ${affectedEstimate.toLocaleString()} people affected.`;
}

export function findDuplicates(
  target: { title: string; description: string; area: string },
  disasterCandidates: Array<{ id: string; title: string; description: string; area: string }>,
  reportCandidates: Array<{ id: string; title: string; description: string; area: string }>,
): DuplicateMatch[] {
  const targetTokens = tokenize(`${target.title} ${target.description}`);

  const score = (candidate: { title: string; description: string; area: string }) => {
    const areaMatch = candidate.area.toLowerCase() === target.area.toLowerCase() ? 0.15 : 0;
    const textScore = jaccard(targetTokens, tokenize(`${candidate.title} ${candidate.description}`));
    return Math.min(1, textScore + areaMatch);
  };

  const disasterMatches: DuplicateMatch[] = disasterCandidates.map((candidate) => ({
    id: candidate.id,
    title: candidate.title,
    score: score(candidate),
    source: "disaster" as const,
  }));
  const reportMatches: DuplicateMatch[] = reportCandidates.map((candidate) => ({
    id: candidate.id,
    title: candidate.title,
    score: score(candidate),
    source: "report" as const,
  }));

  return [...disasterMatches, ...reportMatches]
    .filter((match) => match.score >= 0.2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

export function matchRescueTeams(
  disaster: { type: string; description: string; area: string },
  teams: RescueTeam[],
): RescueMatch[] {
  const disasterTokens = new Set(tokenize(`${disaster.type} ${disaster.description}`));
  const disasterAreaWords = tokenize(disaster.area);

  return teams
    .map((team) => {
      const reasons: string[] = [];
      let score = 0;

      if (team.available && team.status === "AVAILABLE") {
        score += 30;
        reasons.push("Currently available");
      }

      const capabilityHits = team.capabilities.filter((capability) =>
        tokenize(capability).some((word) => disasterTokens.has(word)),
      );
      if (capabilityHits.length) {
        score += Math.min(40, capabilityHits.length * 15);
        reasons.push(`Capabilities match: ${capabilityHits.join(", ")}`);
      }

      const areaWords = tokenize(team.base_area);
      const areaOverlap = areaWords.some((word) => word.length > 3 && disasterAreaWords.includes(word));
      if (areaOverlap) {
        score += 25;
        reasons.push("Based in or near the affected area");
      }

      if (!reasons.length) reasons.push("No strong signals — review manually");

      return { team, score: Math.min(100, score), reasons };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

function getPublicClient(): Client {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

/** Orchestrates the fetch + heuristic scoring for a single report's review card. */
export async function buildReportInsights(supabase: Client, reportId: string): Promise<ReportInsights> {
  const { data: reportRow, error: reportError } = await supabase
    .from("disaster_reports")
    .select(
      "id, title, description, severity, area, affected_estimate, latitude, longitude, status",
    )
    .eq("id", reportId)
    .maybeSingle();
  if (reportError) throw new Error(reportError.message);
  if (!reportRow) throw new Error("Report not found or not accessible");

  const report = reportRow as unknown as DisasterReport;

  const publicClient = getPublicClient();
  const [{ data: disasters }, { data: otherReports }] = await Promise.all([
    publicClient.from("disasters").select("id, title, description, area").limit(200),
    supabase
      .from("disaster_reports")
      .select("id, title, description, area")
      .neq("id", reportId)
      .limit(200),
  ]);

  const suggestedSeverity = suggestSeverity(report.title, report.description, report.affected_estimate);
  const priorityScore = computePriorityScore({
    severity: report.severity,
    affectedEstimate: report.affected_estimate,
    title: report.title,
    description: report.description,
  });
  const summary = summarizeReport(report.title, report.description, report.area, report.affected_estimate);
  const possibleDuplicates = findDuplicates(
    report,
    (disasters ?? []) as unknown as Array<{ id: string; title: string; description: string; area: string }>,
    (otherReports ?? []) as unknown as Array<{ id: string; title: string; description: string; area: string }>,
  );

  return {
    reportId: report.id,
    currentSeverity: report.severity,
    suggestedSeverity,
    severityAgrees: suggestedSeverity === report.severity,
    priorityScore,
    summary,
    possibleDuplicates,
    disclaimer: AI_DISCLAIMER,
  };
}

/** Orchestrates the fetch + heuristic scoring for rescue team dispatch suggestions. */
export async function buildRescueMatches(supabase: Client, disasterId: string) {
  const publicClient = getPublicClient();
  const [{ data: disasterRow, error: disasterError }, { data: teamsRow, error: teamsError }] =
    await Promise.all([
      publicClient.from("disasters").select("id, type, description, area").eq("id", disasterId).maybeSingle(),
      publicClient
        .from("rescue_teams")
        .select(
          "id, name, organisation, base_area, capabilities, members, contact_phone, available, status, disaster_id, notes, created_at, updated_at",
        ),
    ]);
  if (disasterError) throw new Error(disasterError.message);
  if (teamsError) throw new Error(teamsError.message);
  if (!disasterRow) throw new Error("Disaster not found");

  const disaster = disasterRow as unknown as { id: string; type: string; description: string; area: string };
  const teams = (teamsRow ?? []) as unknown as RescueTeam[];
  const matches = matchRescueTeams(disaster, teams);

  return { disasterId, matches, disclaimer: AI_DISCLAIMER };
}
