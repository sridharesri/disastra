import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const ownerType = z.enum(["TEAM", "NGO", "SHELTER"]);

export const getResources = createServerFn({ method: "GET" }).handler(async () => {
  const { fetchResources } = await import("./resources.server");
  return fetchResources();
});

export const getResourceMovements = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ resourceId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { fetchResourceMovements } = await import("./resources.server");
    return fetchResourceMovements(data.resourceId);
  });

export const getResourceAllocations = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ resourceId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { fetchResourceAllocations } = await import("./resources.server");
    return fetchResourceAllocations(data.resourceId);
  });

export const createResourceFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        name: z.string().min(2).max(120),
        category: z.string().min(2).max(60),
        unit: z.string().min(1).max(30).default("units"),
        quantity: z.number().int().min(0).max(10_000_000).default(0),
        owner_type: ownerType,
        owner_id: z.string().uuid(),
        owner_label: z.string().max(140).default(""),
        location_note: z.string().max(200).default(""),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { insertResource } = await import("./resources.server");
    return insertResource(context.supabase as never, data);
  });

export const adjustResourceStockFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        change_amount: z.number().int().min(-1_000_000).max(1_000_000),
        reason: z.string().min(2).max(200),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { adjustResourceStock } = await import("./resources.server");
    const email = (context.claims as { email?: string } | null)?.email ?? null;
    await adjustResourceStock(context.supabase as never, context.userId, email, data);
    return { ok: true };
  });

export const allocateResourceFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        resource_id: z.string().uuid(),
        disaster_id: z.string().uuid(),
        quantity: z.number().int().min(1).max(1_000_000),
        note: z.string().max(300).default(""),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { allocateResource } = await import("./resources.server");
    const email = (context.claims as { email?: string } | null)?.email ?? null;
    await allocateResource(context.supabase as never, context.userId, email, data);
    return { ok: true };
  });
