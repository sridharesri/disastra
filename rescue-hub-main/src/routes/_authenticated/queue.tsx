import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, ShieldX, Sparkles } from "lucide-react";

import { AppLayout } from "@/layouts/app-layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/common/empty-state";
import { SeverityBadge } from "@/components/common/status-badge";
import { useAuth } from "@/hooks/use-auth";
import { getAllReports, reviewReportFn } from "@/lib/workspace.functions";
import { reportInsightsQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/queue")({
  head: () => ({
    meta: [
      { title: "Verification queue — DISASTRA" },
      {
        name: "description",
        content:
          "Responder queue for verifying or rejecting citizen incident reports before they go public.",
      },
      { property: "og:title", content: "Verification queue — DISASTRA" },
      {
        property: "og:description",
        content: "Review citizen reports and publish verified incidents.",
      },
    ],
  }),
  component: QueuePage,
});

function QueuePage() {
  const { role, loading } = useAuth();
  const queryClient = useQueryClient();
  const fetchReports = useServerFn(getAllReports);
  const review = useServerFn(reviewReportFn);
  const [notes, setNotes] = React.useState<Record<string, string>>({});

  const allowed = role === "responder" || role === "admin";

  const { data, isLoading } = useQuery({
    queryKey: ["reports", "all"],
    queryFn: () => fetchReports(),
    enabled: allowed,
  });

  const mutation = useMutation({
    mutationFn: (input: { id: string; decision: "VERIFIED" | "REJECTED" }) =>
      review({ data: { ...input, note: notes[input.id] ?? "" } }),
    onSuccess: (_result, input) => {
      toast.success(input.decision === "VERIFIED" ? "Report verified and published" : "Report rejected");
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
      void queryClient.invalidateQueries({ queryKey: ["disasters"] });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (error: Error) => toast.error(error.message || "Review failed"),
  });

  if (!loading && !allowed) {
    return (
      <AppLayout title="Verification queue">
        <EmptyState
          icon={ShieldX}
          title="Responder access required"
          description="Ask a DISASTRA administrator to grant you the responder role to review incoming reports."
        />
      </AppLayout>
    );
  }

  const pending = (data ?? []).filter((report) => report.status === "PENDING");
  const reviewed = (data ?? []).filter((report) => report.status !== "PENDING");

  return (
    <AppLayout title="Verification queue">
      <div className="mx-auto grid max-w-4xl gap-6">
        {isLoading ? <p className="text-sm text-muted-foreground">Loading queue…</p> : null}

        {!isLoading && pending.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="Queue is clear"
            description="Every submitted report has been reviewed."
          />
        ) : null}

        {pending.map((report) => (
          <Card key={report.id}>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">{report.title}</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">
                  {report.type} · {report.area} · {report.affected_estimate.toLocaleString()} affected ·{" "}
                  {report.reporter_email ?? "citizen"} ·{" "}
                  {new Date(report.created_at).toLocaleString()}
                </p>
              </div>
              <SeverityBadge severity={report.severity} />
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-muted-foreground">{report.description}</p>
              <p className="font-mono text-xs text-muted-foreground">
                {report.latitude.toFixed(4)}, {report.longitude.toFixed(4)}
              </p>
              <ReportInsightsPanel reportId={report.id} />
              <Textarea
                rows={2}
                placeholder="Review note (optional)"
                value={notes[report.id] ?? ""}
                onChange={(event) =>
                  setNotes((prev) => ({ ...prev, [report.id]: event.target.value }))
                }
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate({ id: report.id, decision: "VERIFIED" })}
                >
                  Verify and publish
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate({ id: report.id, decision: "REJECTED" })}
                >
                  Reject
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}

        {reviewed.length ? (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-foreground">Recently reviewed</h3>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {reviewed.slice(0, 10).map((report) => (
                <li key={report.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span className="truncate">{report.title}</span>
                  <Badge variant={report.status === "VERIFIED" ? "default" : "destructive"}>
                    {report.status}
                  </Badge>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </AppLayout>
  );
}

function ReportInsightsPanel({ reportId }: { reportId: string }) {
  const [open, setOpen] = React.useState(false);
  const { data, isLoading, isError } = useQuery({
    ...reportInsightsQuery(reportId),
    enabled: open,
  });

  return (
    <div className="rounded-lg border border-dashed border-border bg-muted/30 p-3">
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-auto gap-1.5 px-1.5 py-1 text-xs"
        onClick={() => setOpen(!open)}
      >
        <Sparkles aria-hidden="true" className="size-3.5" />
        {open ? "Hide AI insights" : "Show AI insights"}
      </Button>

      {open ? (
        <div className="mt-2 space-y-2 text-xs">
          {isLoading ? <p className="text-muted-foreground">Analysing…</p> : null}
          {isError ? <p className="text-destructive">Couldn't compute insights for this report.</p> : null}
          {data ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground">Suggested severity:</span>
                <SeverityBadge severity={data.suggestedSeverity} />
                {data.severityAgrees ? (
                  <span className="text-muted-foreground">(matches submitted severity)</span>
                ) : (
                  <span className="font-medium text-foreground">
                    (submitted as {data.currentSeverity})
                  </span>
                )}
              </div>
              <p>
                <span className="text-muted-foreground">Priority score: </span>
                <span className="font-semibold text-foreground">{data.priorityScore}</span>
                <span className="text-muted-foreground"> / 100</span>
              </p>
              <p className="text-muted-foreground">{data.summary}</p>
              {data.possibleDuplicates.length ? (
                <div>
                  <p className="text-muted-foreground">Possible duplicates:</p>
                  <ul className="mt-1 space-y-1">
                    {data.possibleDuplicates.map((match) => (
                      <li key={`${match.source}-${match.id}`} className="text-foreground">
                        {match.title}{" "}
                        <span className="text-muted-foreground">
                          ({match.source}, {Math.round(match.score * 100)}% similar)
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-muted-foreground">No likely duplicates found.</p>
              )}
              <p className="pt-1 text-[11px] italic text-muted-foreground">{data.disclaimer}</p>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
