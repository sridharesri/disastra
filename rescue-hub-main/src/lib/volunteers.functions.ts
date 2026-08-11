import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const taskStatus = z.enum(["ASSIGNED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]);

export const getVolunteers = createServerFn({ method: "GET" }).handler(async () => {
  const { fetchVolunteers } = await import("./volunteers.server");
  return fetchVolunteers();
});

export const getVolunteerTasks = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ volunteerId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { fetchVolunteerTasks } = await import("./volunteers.server");
    return fetchVolunteerTasks(data.volunteerId);
  });

export const registerVolunteerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        full_name: z.string().min(2).max(120),
        email: z.string().email().max(160).nullable().default(null),
        phone: z.string().max(40).nullable().default(null),
        skills: z.array(z.string().min(1).max(60)).max(12).default([]),
        ngo_id: z.string().uuid().nullable().default(null),
        notes: z.string().max(1000).default(""),
        self: z.boolean().default(true),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { insertVolunteer } = await import("./volunteers.server");
    return insertVolunteer(context.supabase as never, context.userId, data);
  });

export const setVolunteerAvailabilityFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), availability: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { setVolunteerAvailability } = await import("./volunteers.server");
    await setVolunteerAvailability(context.supabase as never, data);
    return { ok: true };
  });

export const updateVolunteerStatusFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["ACTIVE", "INACTIVE"]),
        ngo_id: z.string().uuid().nullable().default(null),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { updateVolunteerStatus } = await import("./volunteers.server");
    await updateVolunteerStatus(context.supabase as never, data);
    return { ok: true };
  });

export const assignVolunteerTaskFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        volunteer_id: z.string().uuid(),
        ngo_id: z.string().uuid().nullable().default(null),
        disaster_id: z.string().uuid().nullable().default(null),
        title: z.string().min(2).max(140),
        description: z.string().max(1000).default(""),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { insertVolunteerTask } = await import("./volunteers.server");
    const email = (context.claims as { email?: string } | null)?.email ?? null;
    return insertVolunteerTask(context.supabase as never, context.userId, email, data);
  });

export const updateVolunteerTaskStatusFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), status: taskStatus }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { updateVolunteerTaskStatus } = await import("./volunteers.server");
    await updateVolunteerTaskStatus(context.supabase as never, data);
    return { ok: true };
  });
