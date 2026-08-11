import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getReportInsightsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ reportId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { buildReportInsights } = await import("./ai.server");
    return buildReportInsights(context.supabase as never, data.reportId);
  });

export const getRescueMatchesFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ disasterId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { buildRescueMatches } = await import("./ai.server");
    return buildRescueMatches(context.supabase as never, data.disasterId);
  });
