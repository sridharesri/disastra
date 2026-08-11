import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Notification, NotificationCategory } from "@/types/notifications";
import type { Severity } from "@/types";

type Client = SupabaseClient<Database>;

const NOTIFICATION_COLUMNS = "id, user_id, title, message, category, severity, link_path, read, created_at";

export async function fetchMyNotifications(supabase: Client, userId: string): Promise<Notification[]> {
  const { data, error } = await supabase
    .from("notifications")
    .select(NOTIFICATION_COLUMNS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Notification[];
}

export async function markNotificationRead(supabase: Client, id: string): Promise<void> {
  const { error } = await supabase.from("notifications").update({ read: true } as never).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function markAllNotificationsRead(supabase: Client, userId: string): Promise<void> {
  const { error } = await supabase
    .from("notifications")
    .update({ read: true } as never)
    .eq("user_id", userId)
    .eq("read", false);
  if (error) throw new Error(error.message);
}

/**
 * Fan out an in-app notification to one or more users. Used by other domains
 * (report review, alert publishing) after their own write succeeds. Failures
 * here are logged but never thrown — a missed notification should not roll
 * back the action that triggered it.
 */
export async function notifyUsers(
  supabase: Client,
  userIds: string[],
  input: {
    title: string;
    message: string;
    category: NotificationCategory;
    severity?: Severity | null;
    link_path?: string | null;
  },
): Promise<void> {
  const distinct = [...new Set(userIds)];
  if (!distinct.length) return;

  const rows = distinct.map((user_id) => ({
    user_id,
    title: input.title,
    message: input.message,
    category: input.category,
    severity: input.severity ?? null,
    link_path: input.link_path ?? null,
  }));

  const { error } = await supabase.from("notifications").insert(rows as never);
  if (error) console.error("[notifications] Failed to fan out notification:", error.message);
}

/** Looks up every user currently holding the responder or admin role. */
export async function fetchResponderAndAdminIds(supabase: Client): Promise<string[]> {
  const { data, error } = await supabase
    .from("user_roles")
    .select("user_id")
    .in("role", ["responder", "admin"]);
  if (error) {
    console.error("[notifications] Failed to look up responders/admins:", error.message);
    return [];
  }
  return [...new Set((data ?? []).map((row) => (row as { user_id: string }).user_id))];
}
