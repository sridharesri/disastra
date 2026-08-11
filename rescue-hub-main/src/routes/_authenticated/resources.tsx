import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Boxes, Plus } from "lucide-react";

import { AppLayout } from "@/layouts/app-layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TextField } from "@/components/common/form-field";
import { EmptyState } from "@/components/common/empty-state";
import { useAuth } from "@/hooks/use-auth";
import {
  disastersQuery,
  ngosQuery,
  resourceMovementsQuery,
  resourcesQuery,
  rescueTeamsQuery,
  sheltersQuery,
} from "@/lib/queries";
import { adjustResourceStockFn, allocateResourceFn, createResourceFn } from "@/lib/resources.functions";
import { RESOURCE_OWNER_TYPES, type Resource, type ResourceOwnerType } from "@/types/resources";

export const Route = createFileRoute("/_authenticated/resources")({
  head: () => ({
    meta: [
      { title: "Resources — DISASTRA" },
      {
        name: "description",
        content: "Inventory per team, NGO and shelter, with allocation to incidents and movement tracking.",
      },
      { property: "og:title", content: "Resources — DISASTRA" },
      { property: "og:description", content: "Track stock levels and allocate resources to incidents." },
    ],
  }),
  component: ResourcesPage,
});

function ResourcesPage() {
  const { role, loading } = useAuth();
  const canManage = role === "responder" || role === "admin";
  const { data: resources, isLoading } = useQuery(resourcesQuery());

  if (!loading && !canManage) {
    return (
      <AppLayout title="Resources">
        <EmptyState
          icon={Boxes}
          title="Responder access required"
          description="Only responders and administrators can manage the resource inventory."
        />
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Resources">
      <div className="space-y-6">
        <CreateResourceCard />

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading inventory…</p>
        ) : !resources?.length ? (
          <EmptyState
            icon={Boxes}
            title="No resources tracked yet"
            description="Add an inventory item to start tracking stock and allocations."
          />
        ) : (
          <div className="grid gap-4">
            {resources.map((resource) => (
              <ResourceCard key={resource.id} resource={resource} />
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}

function OwnerPicker({
  ownerType,
  ownerId,
  onOwnerType,
  onOwnerId,
}: {
  ownerType: ResourceOwnerType;
  ownerId: string;
  onOwnerType: (value: ResourceOwnerType) => void;
  onOwnerId: (value: string, label: string) => void;
}) {
  const { data: teams } = useQuery({ ...rescueTeamsQuery(), enabled: ownerType === "TEAM" });
  const { data: ngos } = useQuery({ ...ngosQuery(), enabled: ownerType === "NGO" });
  const { data: shelters } = useQuery({ ...sheltersQuery(), enabled: ownerType === "SHELTER" });

  const options =
    ownerType === "TEAM"
      ? (teams ?? []).map((team) => ({ id: team.id, label: team.name }))
      : ownerType === "NGO"
        ? (ngos ?? []).map((ngo) => ({ id: ngo.id, label: ngo.name }))
        : (shelters ?? []).map((shelter) => ({ id: shelter.id, label: shelter.name }));

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="resource-owner-type">Held by</Label>
        <select
          id="resource-owner-type"
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={ownerType}
          onChange={(event) => onOwnerType(event.target.value as ResourceOwnerType)}
        >
          {RESOURCE_OWNER_TYPES.map((type) => (
            <option key={type} value={type}>
              {type === "TEAM" ? "Rescue team" : type === "NGO" ? "NGO" : "Shelter"}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="resource-owner-id">Which one</Label>
        <select
          id="resource-owner-id"
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={ownerId}
          onChange={(event) => {
            const label = options.find((option) => option.id === event.target.value)?.label ?? "";
            onOwnerId(event.target.value, label);
          }}
        >
          <option value="">Select…</option>
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function CreateResourceCard() {
  const queryClient = useQueryClient();
  const create = useServerFn(createResourceFn);
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({
    name: "",
    category: "",
    unit: "units",
    quantity: "0",
    owner_type: "TEAM" as ResourceOwnerType,
    owner_id: "",
    owner_label: "",
    location_note: "",
  });

  const mutation = useMutation({
    mutationFn: () =>
      create({
        data: {
          name: form.name.trim(),
          category: form.category.trim(),
          unit: form.unit.trim() || "units",
          quantity: Number(form.quantity) || 0,
          owner_type: form.owner_type,
          owner_id: form.owner_id,
          owner_label: form.owner_label,
          location_note: form.location_note.trim(),
        },
      }),
    onSuccess: () => {
      toast.success("Resource added");
      setForm({
        name: "",
        category: "",
        unit: "units",
        quantity: "0",
        owner_type: "TEAM",
        owner_id: "",
        owner_label: "",
        location_note: "",
      });
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["resources"] });
    },
    onError: (error: Error) => toast.error(error.message || "Could not add resource"),
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="text-base">Add a resource</CardTitle>
          <CardDescription>Track a stock item held by a team, NGO or shelter.</CardDescription>
        </div>
        <Button size="sm" variant={open ? "outline" : "default"} onClick={() => setOpen(!open)}>
          <Plus /> {open ? "Cancel" : "New resource"}
        </Button>
      </CardHeader>
      {open ? (
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              id="res-name"
              label="Name"
              required
              placeholder="Drinking water (20L cans)"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
            <TextField
              id="res-category"
              label="Category"
              required
              placeholder="Water & sanitation"
              value={form.category}
              onChange={(event) => setForm({ ...form, category: event.target.value })}
            />
            <TextField
              id="res-unit"
              label="Unit"
              value={form.unit}
              onChange={(event) => setForm({ ...form, unit: event.target.value })}
            />
            <TextField
              id="res-quantity"
              label="Starting quantity"
              type="number"
              min={0}
              value={form.quantity}
              onChange={(event) => setForm({ ...form, quantity: event.target.value })}
            />
          </div>
          <OwnerPicker
            ownerType={form.owner_type}
            ownerId={form.owner_id}
            onOwnerType={(value) => setForm({ ...form, owner_type: value, owner_id: "", owner_label: "" })}
            onOwnerId={(value, label) => setForm({ ...form, owner_id: value, owner_label: label })}
          />
          <TextField
            id="res-location"
            label="Location note"
            placeholder="Warehouse 2, north depot"
            value={form.location_note}
            onChange={(event) => setForm({ ...form, location_note: event.target.value })}
          />
          <Button
            size="sm"
            disabled={
              mutation.isPending ||
              form.name.trim().length < 2 ||
              form.category.trim().length < 2 ||
              !form.owner_id
            }
            onClick={() => mutation.mutate()}
          >
            Save resource
          </Button>
        </CardContent>
      ) : null}
    </Card>
  );
}

function ResourceCard({ resource }: { resource: Resource }) {
  const queryClient = useQueryClient();
  const { data: disasters } = useQuery(disastersQuery());
  const adjust = useServerFn(adjustResourceStockFn);
  const allocate = useServerFn(allocateResourceFn);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [restockAmount, setRestockAmount] = React.useState("0");
  const [allocation, setAllocation] = React.useState({ disaster_id: "", quantity: "0", note: "" });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["resources"] });

  const adjustMutation = useMutation({
    mutationFn: (input: { change_amount: number; reason: string }) =>
      adjust({ data: { id: resource.id, ...input } }),
    onSuccess: () => {
      toast.success("Stock updated");
      setRestockAmount("0");
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message || "Update failed"),
  });

  const allocateMutation = useMutation({
    mutationFn: () =>
      allocate({
        data: {
          resource_id: resource.id,
          disaster_id: allocation.disaster_id,
          quantity: Number(allocation.quantity) || 0,
          note: allocation.note.trim(),
        },
      }),
    onSuccess: () => {
      toast.success("Resource allocated to incident");
      setAllocation({ disaster_id: "", quantity: "0", note: "" });
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message || "Could not allocate"),
  });

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle className="text-base">{resource.name}</CardTitle>
          <CardDescription>
            {resource.category} · {resource.owner_label || resource.owner_type}
            {resource.location_note ? ` · ${resource.location_note}` : ""}
          </CardDescription>
        </div>
        <Badge variant={resource.quantity === 0 ? "destructive" : "default"}>
          {resource.quantity.toLocaleString()} {resource.unit}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <div className="space-y-1.5">
            <Label htmlFor={`restock-${resource.id}`}>Adjust stock (+/-)</Label>
            <Input
              id={`restock-${resource.id}`}
              inputMode="numeric"
              value={restockAmount}
              onChange={(event) => setRestockAmount(event.target.value)}
            />
          </div>
          <Button
            size="sm"
            className="self-end"
            disabled={adjustMutation.isPending || Number(restockAmount) === 0}
            onClick={() =>
              adjustMutation.mutate({
                change_amount: Number(restockAmount) || 0,
                reason: Number(restockAmount) > 0 ? "Restock" : "Manual adjustment",
              })
            }
          >
            Apply
          </Button>
        </div>

        <div className="space-y-3 border-t border-border pt-3">
          <p className="text-sm font-medium text-foreground">Allocate to an incident</p>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <div className="space-y-1.5">
              <Label htmlFor={`alloc-disaster-${resource.id}`}>Incident</Label>
              <select
                id={`alloc-disaster-${resource.id}`}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={allocation.disaster_id}
                onChange={(event) => setAllocation({ ...allocation, disaster_id: event.target.value })}
              >
                <option value="">Select an incident…</option>
                {(disasters ?? []).map((disaster) => (
                  <option key={disaster.id} value={disaster.id}>
                    {disaster.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`alloc-qty-${resource.id}`}>Quantity</Label>
              <Input
                id={`alloc-qty-${resource.id}`}
                inputMode="numeric"
                className="w-28"
                value={allocation.quantity}
                onChange={(event) => setAllocation({ ...allocation, quantity: event.target.value })}
              />
            </div>
          </div>
          <TextField
            id={`alloc-note-${resource.id}`}
            label="Note"
            placeholder="Delivered to relief camp A"
            value={allocation.note}
            onChange={(event) => setAllocation({ ...allocation, note: event.target.value })}
          />
          <Button
            size="sm"
            disabled={
              allocateMutation.isPending || !allocation.disaster_id || Number(allocation.quantity) <= 0
            }
            onClick={() => allocateMutation.mutate()}
          >
            Allocate
          </Button>
        </div>

        <div>
          <Button size="sm" variant="ghost" onClick={() => setHistoryOpen(!historyOpen)}>
            {historyOpen ? "Hide movement history" : "Show movement history"}
          </Button>
          {historyOpen ? <ResourceHistory resourceId={resource.id} /> : null}
        </div>
      </CardContent>
    </Card>
  );
}

function ResourceHistory({ resourceId }: { resourceId: string }) {
  const { data, isLoading } = useQuery(resourceMovementsQuery(resourceId));

  if (isLoading) return <p className="mt-2 text-sm text-muted-foreground">Loading history…</p>;
  if (!data?.length) return <p className="mt-2 text-sm text-muted-foreground">No stock movements logged yet.</p>;

  return (
    <ol className="mt-2 space-y-2 border-l border-border pl-4">
      {data.map((entry) => (
        <li key={entry.id} className="text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className={entry.change_amount >= 0 ? "text-resolved" : "text-critical"}>
              {entry.change_amount >= 0 ? "+" : ""}
              {entry.change_amount}
            </span>
            <span className="text-muted-foreground">{entry.reason}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            {new Date(entry.created_at).toLocaleString()}
            {entry.actor_email ? ` · by ${entry.actor_email}` : ""}
          </p>
        </li>
      ))}
    </ol>
  );
}
