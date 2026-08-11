# DISASTRA — Restore the Build, Then Ship the 8 Pending Phases

## Current state (verified)

This workspace is the blank starter again: `src/routes/index.tsx` is still the placeholder image, there are no components, no backend integration folder, and no migrations. The uploaded zip contains the full earlier DISASTRA build (156 files): design system, public pages (Home, Map, Disasters list/detail, Alerts, Shelters, Hospitals, NGOs, History, Safety, About), auth plus a guarded area (report, my-reports, verification queue, operations, admin), server functions split into `*.functions.ts` / `*.server.ts`, and three SQL migrations.

So the pending phases can't be built on top of nothing — the restore has to come first.

## Step 0 — Restore and get green

- Copy the app files from the zip into the workspace (routes, components, layouts, hooks, context, lib, types, constants, assets, styles, config, migrations), excluding git metadata and the bundled `.env`.
- Install missing dependencies (Leaflet, react-leaflet, recharts, export libs as needed).
- Enable the built-in Cloud backend, apply the three migrations, regenerate the client and types for this project.
- Smoke-check: landing page replaces the placeholder, seeded rows render, sign up / sign in works, a citizen report reaches the queue, operations writes persist, production build passes.

## Then the phases, one at a time (pausing after each for review)

1. **Rescue teams** — `rescue_teams` table plus assignments; UI to manage teams, availability and capabilities; lifecycle AVAILABLE → DISPATCHED → ON_THE_WAY → ON_SITE → RESCUING → COMPLETED enforced server-side.
2. **NGO operations & volunteers** — NGO relief operations, volunteer profiles, skills, availability, task assignment.
3. **Resources** — inventory per team/NGO/shelter, allocation to incidents, stock tracking with audit of movements.
4. **Alerts & notifications** — in-app notification centre, per-user read/unread state, live updates over the database realtime channel (no polling fakes).
5. **AI intelligence** — classification, severity recommendation, 0–100 priority score, summarisation, duplicate detection, NGO/rescue matching, image analysis. Every output labelled "AI Recommendation — Human Authority Makes Final Decision"; nothing auto-dispatches.
6. **Analytics & exports** — Recharts dashboards plus server-generated PDF/CSV/XLSX export with date, type, severity, status, verification and location filters, scoped by role.
7. **Role-scoped dashboards** — dedicated landing surfaces for Citizen, Authority/Admin, NGO, Rescue Team and Volunteer over the above data.
8. **Final polish** — accessibility pass, responsive pass, unique per-route SEO metadata, consistent loading/empty/error/retry states, pagination, debounced search, clean production build.

## Technical notes

- Each phase ships its own migration: `CREATE TABLE` → `GRANT` → `ENABLE ROW LEVEL SECURITY` → policies. Roles stay in the existing roles table behind a security-definer check.
- Writes go through `createServerFn` with auth middleware; public reads use unauthenticated handlers with narrow anon SELECT policies. Server-side authorisation is authoritative — the UI never decides access.
- Lifecycle transitions (rescue status, task status, allocations) validated in the server function, not just the dropdown.
- Exports and AI calls run server-side so no unauthorised row or personal field leaks; AI uses the built-in AI gateway.
- The map stays browser-only behind a client-only wrapper.

## Out of scope

SMS/push delivery, external agency data feeds, live GPS vehicle tracking.

## Status update — 2026-08-11

Phases 1–5 are now built:

1. **Rescue teams** — done (pre-existing).
2. **NGO operations & volunteers** — done. `volunteers` + `volunteer_tasks` tables, RLS, self-registration, responder-managed NGO assignment and task assignment, `/volunteers` page.
3. **Resources** — done. `resources` + `resource_allocations` + `resource_movements` tables, RLS, stock adjustment and incident allocation with audit trail, `/resources` page.
4. **Alerts & notifications** — done. `notifications` table (realtime-enabled), per-user read/unread state, notification bell with a live Supabase channel subscription. Report submission, report review, alert publishing and rescue team status changes all fan out notifications.
5. **AI intelligence** — done as a deterministic, rule-based scoring engine (`src/lib/ai.server.ts`), not an LLM call — no AI gateway credentials are configured in this environment. Severity suggestion, 0–100 priority score, extractive summary and duplicate detection surface on the verification queue; rescue-team match scoring (capability, availability, area) surfaces on the rescue teams page. Every output carries "AI Recommendation — Human Authority Makes Final Decision" and nothing auto-dispatches. Swapping in a real LLM call later just means replacing the internals of `ai.server.ts` — the function signatures and callers stay the same. Image analysis was not built: there is no image upload/storage capability in the app yet.

Phases 6–8 (analytics & exports, role-scoped dashboards, final polish) remain pending.

