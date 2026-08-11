export type ResourceOwnerType = "TEAM" | "NGO" | "SHELTER";

export const RESOURCE_OWNER_TYPES: ResourceOwnerType[] = ["TEAM", "NGO", "SHELTER"];

export type Resource = {
  id: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  owner_type: ResourceOwnerType;
  owner_id: string;
  owner_label: string;
  location_note: string;
  created_at: string;
  updated_at: string;
};

export type ResourceAllocation = {
  id: string;
  resource_id: string;
  disaster_id: string;
  quantity: number;
  allocated_by: string | null;
  allocated_by_email: string | null;
  note: string;
  created_at: string;
};

export type ResourceMovement = {
  id: string;
  resource_id: string;
  change_amount: number;
  reason: string;
  actor_id: string | null;
  actor_email: string | null;
  created_at: string;
};
