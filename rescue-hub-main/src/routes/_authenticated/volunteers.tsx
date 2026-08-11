import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { HandHeart, Plus } from "lucide-react";

import { AppLayout } from "@/layouts/app-layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { TextAreaField, TextField } from "@/components/common/form-field";
import { EmptyState } from "@/components/common/empty-state";
import { useAuth } from "@/hooks/use-auth";
import { disastersQuery, ngosQuery, volunteerTasksQuery, volunteersQuery } from "@/lib/queries";
import {
  assignVolunteerTaskFn,
  registerVolunteerFn,
  setVolunteerAvailabilityFn,
  updateVolunteerStatusFn,
} from "@/lib/volunteers.functions";
import type { Volunteer } from "@/types/volunteers";

export const Route = createFileRoute("/_authenticated/volunteers")({
  head: () => ({
    meta: [
      { title: "Volunteers — DISASTRA" },
      {
        name: "description",
        content: "NGO operations and volunteer coordination: profiles, skills, availability and task assignment.",
      },
      { property: "og:title", content: "Volunteers — DISASTRA" },
      {
        property: "og:description",
        content: "Register volunteers, track availability and assign relief tasks.",
      },
    ],
  }),
  component: VolunteersPage,
});

function VolunteersPage() {
  const { role } = useAuth();
  const canManage = role === "responder" || role === "admin";
  const { data: volunteers, isLoading } = useQuery(volunteersQuery());
  const { data: ngos } = useQuery(ngosQuery());

  return (
    <AppLayout title="Volunteers">
      <div className="space-y-6">
        <RegisterVolunteerCard />

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading volunteers…</p>
        ) : !volunteers?.length ? (
          <EmptyState
            icon={HandHeart}
            title="No volunteers registered yet"
            description="Register a volunteer to start tracking skills, availability and task assignment."
          />
        ) : (
          <div className="grid gap-4">
            {volunteers.map((volunteer) => (
              <VolunteerCard
                key={volunteer.id}
                volunteer={volunteer}
                canManage={canManage}
                ngos={ngos ?? []}
              />
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}

function RegisterVolunteerCard() {
  const queryClient = useQueryClient();
  const register = useServerFn(registerVolunteerFn);
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({
    full_name: "",
    email: "",
    phone: "",
    skills: "",
    notes: "",
  });

  const mutation = useMutation({
    mutationFn: () =>
      register({
        data: {
          full_name: form.full_name.trim(),
          email: form.email.trim() || null,
          phone: form.phone.trim() || null,
          skills: form.skills
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean),
          notes: form.notes.trim(),
          ngo_id: null,
          self: true,
        },
      }),
    onSuccess: () => {
      toast.success("You're registered as a volunteer");
      setForm({ full_name: "", email: "", phone: "", skills: "", notes: "" });
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["volunteers"] });
    },
    onError: (error: Error) => toast.error(error.message || "Could not register"),
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="text-base">Register as a volunteer</CardTitle>
          <CardDescription>Add your skills and contact details so coordinators can reach you.</CardDescription>
        </div>
        <Button size="sm" variant={open ? "outline" : "default"} onClick={() => setOpen(!open)}>
          <Plus /> {open ? "Cancel" : "Register"}
        </Button>
      </CardHeader>
      {open ? (
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              id="vol-name"
              label="Full name"
              required
              value={form.full_name}
              onChange={(event) => setForm({ ...form, full_name: event.target.value })}
            />
            <TextField
              id="vol-email"
              label="Email"
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
            <TextField
              id="vol-phone"
              label="Phone"
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
            />
            <TextField
              id="vol-skills"
              label="Skills"
              hint="Comma separated, e.g. First aid, Cooking, Driving"
              value={form.skills}
              onChange={(event) => setForm({ ...form, skills: event.target.value })}
            />
          </div>
          <TextAreaField
            id="vol-notes"
            label="Notes"
            rows={2}
            value={form.notes}
            onChange={(event) => setForm({ ...form, notes: event.target.value })}
          />
          <Button
            size="sm"
            disabled={mutation.isPending || form.full_name.trim().length < 2}
            onClick={() => mutation.mutate()}
          >
            Save
          </Button>
        </CardContent>
      ) : null}
    </Card>
  );
}

function VolunteerCard({
  volunteer,
  canManage,
  ngos,
}: {
  volunteer: Volunteer;
  canManage: boolean;
  ngos: Array<{ id: string; name: string }>;
}) {
  const queryClient = useQueryClient();
  const { data: disasters } = useQuery({ ...disastersQuery(), enabled: canManage });
  const toggleAvailability = useServerFn(setVolunteerAvailabilityFn);
  const updateStatus = useServerFn(updateVolunteerStatusFn);
  const assignTask = useServerFn(assignVolunteerTaskFn);
  const [tasksOpen, setTasksOpen] = React.useState(false);
  const [ngoId, setNgoId] = React.useState(volunteer.ngo_id ?? "");
  const [taskForm, setTaskForm] = React.useState({ title: "", description: "", disaster_id: "" });

  React.useEffect(() => {
    setNgoId(volunteer.ngo_id ?? "");
  }, [volunteer.ngo_id]);

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["volunteers"] });

  const availabilityMutation = useMutation({
    mutationFn: (availability: boolean) => toggleAvailability({ data: { id: volunteer.id, availability } }),
    onSuccess: () => {
      toast.success("Availability updated");
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message || "Update failed"),
  });

  const statusMutation = useMutation({
    mutationFn: (status: "ACTIVE" | "INACTIVE") =>
      updateStatus({ data: { id: volunteer.id, status, ngo_id: ngoId || null } }),
    onSuccess: () => {
      toast.success("Volunteer updated");
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message || "Update failed"),
  });

  const taskMutation = useMutation({
    mutationFn: () =>
      assignTask({
        data: {
          volunteer_id: volunteer.id,
          ngo_id: volunteer.ngo_id,
          disaster_id: taskForm.disaster_id || null,
          title: taskForm.title.trim(),
          description: taskForm.description.trim(),
        },
      }),
    onSuccess: () => {
      toast.success("Task assigned");
      setTaskForm({ title: "", description: "", disaster_id: "" });
      void queryClient.invalidateQueries({ queryKey: ["volunteers", "tasks", volunteer.id] });
    },
    onError: (error: Error) => toast.error(error.message || "Could not assign task"),
  });

  const ngoName = ngos.find((ngo) => ngo.id === volunteer.ngo_id)?.name;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle className="text-base">{volunteer.full_name}</CardTitle>
          <CardDescription>
            {ngoName ? `${ngoName} · ` : ""}
            {volunteer.email ?? "No email"}
            {volunteer.phone ? ` · ${volunteer.phone}` : ""}
          </CardDescription>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge variant={volunteer.status === "ACTIVE" ? "default" : "secondary"}>{volunteer.status}</Badge>
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {volunteer.availability ? "Available" : "Unavailable"}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {volunteer.skills.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {volunteer.skills.map((skill) => (
              <li
                key={skill}
                className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs text-muted-foreground"
              >
                {skill}
              </li>
            ))}
          </ul>
        ) : null}

        {volunteer.notes ? <p className="text-sm text-muted-foreground">{volunteer.notes}</p> : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={availabilityMutation.isPending}
            onClick={() => availabilityMutation.mutate(!volunteer.availability)}
          >
            {volunteer.availability ? "Mark unavailable" : "Mark available"}
          </Button>
        </div>

        {canManage ? (
          <div className="space-y-3 border-t border-border pt-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor={`ngo-${volunteer.id}`}>NGO</Label>
                <select
                  id={`ngo-${volunteer.id}`}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={ngoId}
                  onChange={(event) => setNgoId(event.target.value)}
                >
                  <option value="">Unaffiliated</option>
                  {ngos.map((ngo) => (
                    <option key={ngo.id} value={ngo.id}>
                      {ngo.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={statusMutation.isPending}
                  onClick={() => statusMutation.mutate(volunteer.status === "ACTIVE" ? "INACTIVE" : "ACTIVE")}
                >
                  {volunteer.status === "ACTIVE" ? "Set inactive" : "Set active"}
                </Button>
                <Button
                  size="sm"
                  disabled={statusMutation.isPending}
                  onClick={() => statusMutation.mutate(volunteer.status)}
                >
                  Save NGO
                </Button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                id={`task-title-${volunteer.id}`}
                label="Task title"
                placeholder="Load relief supplies"
                value={taskForm.title}
                onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })}
              />
              <div className="space-y-1.5">
                <Label htmlFor={`task-disaster-${volunteer.id}`}>Linked incident</Label>
                <select
                  id={`task-disaster-${volunteer.id}`}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={taskForm.disaster_id}
                  onChange={(event) => setTaskForm({ ...taskForm, disaster_id: event.target.value })}
                >
                  <option value="">None</option>
                  {(disasters ?? []).map((disaster) => (
                    <option key={disaster.id} value={disaster.id}>
                      {disaster.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <TextAreaField
              id={`task-desc-${volunteer.id}`}
              label="Task description"
              rows={2}
              value={taskForm.description}
              onChange={(event) => setTaskForm({ ...taskForm, description: event.target.value })}
            />
            <Button
              size="sm"
              disabled={taskMutation.isPending || taskForm.title.trim().length < 2}
              onClick={() => taskMutation.mutate()}
            >
              Assign task
            </Button>
          </div>
        ) : null}

        <div>
          <Button size="sm" variant="ghost" onClick={() => setTasksOpen(!tasksOpen)}>
            {tasksOpen ? "Hide tasks" : "Show tasks"}
          </Button>
          {tasksOpen ? <VolunteerTasks volunteerId={volunteer.id} /> : null}
        </div>
      </CardContent>
    </Card>
  );
}

function VolunteerTasks({ volunteerId }: { volunteerId: string }) {
  const { data, isLoading } = useQuery(volunteerTasksQuery(volunteerId));

  if (isLoading) return <p className="mt-2 text-sm text-muted-foreground">Loading tasks…</p>;
  if (!data?.length) return <p className="mt-2 text-sm text-muted-foreground">No tasks assigned yet.</p>;

  return (
    <ol className="mt-2 space-y-2 border-l border-border pl-4">
      {data.map((task) => (
        <li key={task.id} className="text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-foreground">{task.title}</span>
            <Badge variant="outline">{task.status.replace(/_/g, " ")}</Badge>
          </div>
          {task.description ? <p className="mt-1 text-muted-foreground">{task.description}</p> : null}
          <p className="text-xs text-muted-foreground">
            {new Date(task.created_at).toLocaleString()}
            {task.assigned_by_email ? ` · assigned by ${task.assigned_by_email}` : ""}
          </p>
        </li>
      ))}
    </ol>
  );
}
