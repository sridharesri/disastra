import type { Severity } from "@/types";

export type NotificationCategory = "ALERT" | "REPORT" | "RESCUE" | "SYSTEM";

export type Notification = {
  id: string;
  user_id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  severity: Severity | null;
  link_path: string | null;
  read: boolean;
  created_at: string;
};
