import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Resource, ResourceAllocation, ResourceMovement, ResourceOwnerType } from "@/types/resources";

type Client = SupabaseClient<Database>;

const RESOURCE_COLUMNS =
  "id, name, category, unit, quantity, owner_type, owner_id, owner_label, location_note, created_at, updated_at";
const ALLOCATION_COLUMNS =
  "id, resource_id, disaster_id, quantity, allocated_by, allocated_by_email, note, created_at";
const MOVEMENT_COLUMNS = "id, resource_id, change_amount, reason, actor_id, actor_email, created_at";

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

export async function fetchResources(): Promise<Resource[]> {
  const supabase = getPublicClient();
  const { data, error } = await supabase
    .from("resources")
    .select(RESOURCE_COLUMNS)
    .order("category", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Resource[];
}

export async function fetchResourceMovements(resourceId: string): Promise<ResourceMovement[]> {
  const supabase = getPublicClient();
  const { data, error } = await supabase
    .from("resource_movements")
    .select(MOVEMENT_COLUMNS)
    .eq("resource_id", resourceId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as ResourceMovement[];
}

export async function fetchResourceAllocations(resourceId: string): Promise<ResourceAllocation[]> {
  const supabase = getPublicClient();
  const { data, error } = await supabase
    .from("resource_allocations")
    .select(ALLOCATION_COLUMNS)
    .eq("resource_id", resourceId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as ResourceAllocation[];
}

export async function insertResource(
  supabase: Client,
  input: {
    name: string;
    category: string;
    unit: string;
    quantity: number;
    owner_type: ResourceOwnerType;
    owner_id: string;
    owner_label: string;
    location_note: string;
  },
): Promise<Resource> {
  const { data, error } = await supabase
    .from("resources")
    .insert(input as never)
    .select(RESOURCE_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return data as unknown as Resource;
}

/** Restock or consume stock directly (no incident tie-in), logging the movement. */
export async function adjustResourceStock(
  supabase: Client,
  userId: string,
  email: string | null,
  input: { id: string; change_amount: number; reason: string },
): Promise<void> {
  const { data: current, error: readError } = await supabase
    .from("resources")
    .select("id, quantity")
    .eq("id", input.id)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (!current) throw new Error("Resource not found");

  const nextQuantity = (current as { quantity: number }).quantity + input.change_amount;
  if (nextQuantity < 0) throw new Error("This change would take stock below zero");

  const { error } = await supabase
    .from("resources")
    .update({ quantity: nextQuantity } as never)
    .eq("id", input.id);
  if (error) throw new Error(error.message);

  const { error: logError } = await supabase.from("resource_movements").insert({
    resource_id: input.id,
    change_amount: input.change_amount,
    reason: input.reason,
    actor_id: userId,
    actor_email: email,
  } as never);
  if (logError) throw new Error(logError.message);
}

/** Allocate stock to an incident: decrements inventory and records the allocation + movement. */
export async function allocateResource(
  supabase: Client,
  userId: string,
  email: string | null,
  input: { resource_id: string; disaster_id: string; quantity: number; note: string },
): Promise<void> {
  const { data: current, error: readError } = await supabase
    .from("resources")
    .select("id, quantity, name")
    .eq("id", input.resource_id)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (!current) throw new Error("Resource not found");

  const row = current as { id: string; quantity: number; name: string };
  if (input.quantity > row.quantity) {
    throw new Error(`Only ${row.quantity} ${row.name} available to allocate`);
  }

  const { error } = await supabase
    .from("resources")
    .update({ quantity: row.quantity - input.quantity } as never)
    .eq("id", input.resource_id);
  if (error) throw new Error(error.message);

  const { error: allocationError } = await supabase.from("resource_allocations").insert({
    resource_id: input.resource_id,
    disaster_id: input.disaster_id,
    quantity: input.quantity,
    allocated_by: userId,
    allocated_by_email: email,
    note: input.note,
  } as never);
  if (allocationError) throw new Error(allocationError.message);

  const { error: movementError } = await supabase.from("resource_movements").insert({
    resource_id: input.resource_id,
    change_amount: -input.quantity,
    reason: `Allocated to incident${input.note ? `: ${input.note}` : ""}`,
    actor_id: userId,
    actor_email: email,
  } as never);
  if (movementError) throw new Error(movementError.message);
}
