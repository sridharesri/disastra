import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getMyNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { fetchMyNotifications } = await import("./notifications.server");
    return fetchMyNotifications(context.supabase as never, context.userId);
  });

export const markNotificationReadFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { markNotificationRead } = await import("./notifications.server");
    await markNotificationRead(context.supabase as never, data.id);
    return { ok: true };
  });

export const markAllNotificationsReadFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { markAllNotificationsRead } = await import("./notifications.server");
    await markAllNotificationsRead(context.supabase as never, context.userId);
    return { ok: true };
  });
