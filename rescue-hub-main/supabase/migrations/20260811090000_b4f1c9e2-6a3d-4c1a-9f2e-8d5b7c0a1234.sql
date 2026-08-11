-- Phase 2: NGO operations & volunteers
CREATE TYPE public.volunteer_status AS ENUM ('ACTIVE','INACTIVE');
CREATE TYPE public.task_status AS ENUM ('ASSIGNED','IN_PROGRESS','COMPLETED','CANCELLED');

CREATE TABLE public.volunteers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID,
  full_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  skills TEXT[] NOT NULL DEFAULT '{}',
  availability BOOLEAN NOT NULL DEFAULT true,
  status public.volunteer_status NOT NULL DEFAULT 'ACTIVE',
  ngo_id UUID REFERENCES public.ngos(id) ON DELETE SET NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE TABLE public.volunteer_tasks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  volunteer_id UUID NOT NULL REFERENCES public.volunteers(id) ON DELETE CASCADE,
  ngo_id UUID REFERENCES public.ngos(id) ON DELETE SET NULL,
  disaster_id UUID REFERENCES public.disasters(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status public.task_status NOT NULL DEFAULT 'ASSIGNED',
  assigned_by UUID,
  assigned_by_email TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX volunteers_ngo_idx ON public.volunteers (ngo_id);
CREATE INDEX volunteers_user_idx ON public.volunteers (user_id);
CREATE INDEX volunteer_tasks_volunteer_idx ON public.volunteer_tasks (volunteer_id, created_at DESC);
CREATE INDEX volunteer_tasks_disaster_idx ON public.volunteer_tasks (disaster_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.volunteers TO authenticated;
GRANT ALL ON public.volunteers TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.volunteer_tasks TO authenticated;
GRANT ALL ON public.volunteer_tasks TO service_role;

ALTER TABLE public.volunteers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteer_tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read volunteers"
  ON public.volunteers FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can register themselves as a volunteer"
  ON public.volunteers FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Responders can register any volunteer"
  ON public.volunteers FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'responder') OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Volunteers can update their own profile"
  ON public.volunteers FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Responders can update any volunteer"
  ON public.volunteers FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'responder') OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'responder') OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete volunteers"
  ON public.volunteers FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Authenticated can read volunteer tasks"
  ON public.volunteer_tasks FOR SELECT TO authenticated USING (true);

CREATE POLICY "Responders can assign tasks"
  ON public.volunteer_tasks FOR INSERT TO authenticated
  WITH CHECK (
    (public.has_role(auth.uid(), 'responder') OR public.has_role(auth.uid(), 'admin'))
    AND assigned_by = auth.uid()
  );

CREATE POLICY "Responders can update any task"
  ON public.volunteer_tasks FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'responder') OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'responder') OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Volunteers can update their own task status"
  ON public.volunteer_tasks FOR UPDATE TO authenticated
  USING (volunteer_id IN (SELECT id FROM public.volunteers WHERE user_id = auth.uid()))
  WITH CHECK (volunteer_id IN (SELECT id FROM public.volunteers WHERE user_id = auth.uid()));

CREATE TRIGGER update_volunteers_updated_at
  BEFORE UPDATE ON public.volunteers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_volunteer_tasks_updated_at
  BEFORE UPDATE ON public.volunteer_tasks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Phase 3: Resources
CREATE TYPE public.resource_owner_type AS ENUM ('TEAM','NGO','SHELTER');

CREATE TABLE public.resources (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'units',
  quantity INTEGER NOT NULL DEFAULT 0,
  owner_type public.resource_owner_type NOT NULL,
  owner_id UUID NOT NULL,
  owner_label TEXT NOT NULL DEFAULT '',
  location_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT resources_quantity_nonneg CHECK (quantity >= 0)
);

CREATE TABLE public.resource_allocations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  resource_id UUID NOT NULL REFERENCES public.resources(id) ON DELETE CASCADE,
  disaster_id UUID NOT NULL REFERENCES public.disasters(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  allocated_by UUID,
  allocated_by_email TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE TABLE public.resource_movements (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  resource_id UUID NOT NULL REFERENCES public.resources(id) ON DELETE CASCADE,
  change_amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  actor_id UUID,
  actor_email TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX resources_owner_idx ON public.resources (owner_type, owner_id);
CREATE INDEX resource_allocations_resource_idx ON public.resource_allocations (resource_id, created_at DESC);
CREATE INDEX resource_allocations_disaster_idx ON public.resource_allocations (disaster_id);
CREATE INDEX resource_movements_resource_idx ON public.resource_movements (resource_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.resources TO authenticated;
GRANT ALL ON public.resources TO service_role;
GRANT SELECT, INSERT ON public.resource_allocations TO authenticated;
GRANT ALL ON public.resource_allocations TO service_role;
GRANT SELECT, INSERT ON public.resource_movements TO authenticated;
GRANT ALL ON public.resource_movements TO service_role;

ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_movements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read resources"
  ON public.resources FOR SELECT TO authenticated USING (true);
CREATE POLICY "Responders can manage resources"
  ON public.resources FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'responder') OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Responders can update resources"
  ON public.resources FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'responder') OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'responder') OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete resources"
  ON public.resources FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Authenticated can read resource allocations"
  ON public.resource_allocations FOR SELECT TO authenticated USING (true);
CREATE POLICY "Responders can allocate resources"
  ON public.resource_allocations FOR INSERT TO authenticated
  WITH CHECK (
    (public.has_role(auth.uid(), 'responder') OR public.has_role(auth.uid(), 'admin'))
    AND allocated_by = auth.uid()
  );

CREATE POLICY "Authenticated can read resource movements"
  ON public.resource_movements FOR SELECT TO authenticated USING (true);
CREATE POLICY "Responders can log resource movements"
  ON public.resource_movements FOR INSERT TO authenticated
  WITH CHECK (
    (public.has_role(auth.uid(), 'responder') OR public.has_role(auth.uid(), 'admin'))
    AND actor_id = auth.uid()
  );

CREATE TRIGGER update_resources_updated_at
  BEFORE UPDATE ON public.resources
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Phase 4: Alerts & notifications (in-app notification centre)
CREATE TYPE public.notification_category AS ENUM ('ALERT','REPORT','RESCUE','SYSTEM');

CREATE TABLE public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  category public.notification_category NOT NULL DEFAULT 'SYSTEM',
  severity public.severity_level,
  link_path TEXT,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX notifications_user_unread_idx ON public.notifications (user_id, read, created_at DESC);

GRANT SELECT, UPDATE, INSERT ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read their own notifications"
  ON public.notifications FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can mark their own notifications read"
  ON public.notifications FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can notify themselves"
  ON public.notifications FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Responders can notify any user"
  ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'responder') OR public.has_role(auth.uid(), 'admin'));

ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
