import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { TaskStatus, Volunteer, VolunteerTask } from "@/types/volunteers";

type Client = SupabaseClient<Database>;

const VOLUNTEER_COLUMNS =
  "id, user_id, full_name, email, phone, skills, availability, status, ngo_id, notes, created_at, updated_at";
const TASK_COLUMNS =
  "id, volunteer_id, ngo_id, disaster_id, title, description, status, assigned_by, assigned_by_email, created_at, updated_at";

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

export async function fetchVolunteers(): Promise<Volunteer[]> {
  const supabase = getPublicClient();
  const { data, error } = await supabase
    .from("volunteers")
    .select(VOLUNTEER_COLUMNS)
    .order("full_name", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Volunteer[];
}

export async function fetchVolunteerTasks(volunteerId: string): Promise<VolunteerTask[]> {
  const supabase = getPublicClient();
  const { data, error } = await supabase
    .from("volunteer_tasks")
    .select(TASK_COLUMNS)
    .eq("volunteer_id", volunteerId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as VolunteerTask[];
}

export async function insertVolunteer(
  supabase: Client,
  userId: string,
  input: {
    full_name: string;
    email: string | null;
    phone: string | null;
    skills: string[];
    ngo_id: string | null;
    notes: string;
    self: boolean;
  },
): Promise<Volunteer> {
  const { self, ...rest } = input;
  const { data, error } = await supabase
    .from("volunteers")
    .insert({ ...rest, user_id: self ? userId : null } as never)
    .select(VOLUNTEER_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return data as unknown as Volunteer;
}

export async function setVolunteerAvailability(
  supabase: Client,
  input: { id: string; availability: boolean },
): Promise<void> {
  const { error } = await supabase
    .from("volunteers")
    .update({ availability: input.availability } as never)
    .eq("id", input.id);
  if (error) throw new Error(error.message);
}

export async function updateVolunteerStatus(
  supabase: Client,
  input: { id: string; status: "ACTIVE" | "INACTIVE"; ngo_id: string | null },
): Promise<void> {
  const { error } = await supabase
    .from("volunteers")
    .update({ status: input.status, ngo_id: input.ngo_id } as never)
    .eq("id", input.id);
  if (error) throw new Error(error.message);
}

export async function insertVolunteerTask(
  supabase: Client,
  userId: string,
  email: string | null,
  input: {
    volunteer_id: string;
    ngo_id: string | null;
    disaster_id: string | null;
    title: string;
    description: string;
  },
): Promise<VolunteerTask> {
  const { data, error } = await supabase
    .from("volunteer_tasks")
    .insert({ ...input, assigned_by: userId, assigned_by_email: email } as never)
    .select(TASK_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return data as unknown as VolunteerTask;
}

export async function updateVolunteerTaskStatus(
  supabase: Client,
  input: { id: string; status: TaskStatus },
): Promise<void> {
  const { error } = await supabase
    .from("volunteer_tasks")
    .update({ status: input.status } as never)
    .eq("id", input.id);
  if (error) throw new Error(error.message);
}
