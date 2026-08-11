export type VolunteerStatus = "ACTIVE" | "INACTIVE";
export type TaskStatus = "ASSIGNED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

export const TASK_STATUSES: TaskStatus[] = ["ASSIGNED", "IN_PROGRESS", "COMPLETED", "CANCELLED"];

export type Volunteer = {
  id: string;
  user_id: string | null;
  full_name: string;
  email: string | null;
  phone: string | null;
  skills: string[];
  availability: boolean;
  status: VolunteerStatus;
  ngo_id: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
};

export type VolunteerTask = {
  id: string;
  volunteer_id: string;
  ngo_id: string | null;
  disaster_id: string | null;
  title: string;
  description: string;
  status: TaskStatus;
  assigned_by: string | null;
  assigned_by_email: string | null;
  created_at: string;
  updated_at: string;
};
