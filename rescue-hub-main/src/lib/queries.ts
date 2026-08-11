import { queryOptions } from "@tanstack/react-query";
import {
  getAlerts,
  getArchivedDisasters,
  getDisasterDetail,
  getDisasters,
  getHospitals,
  getMapData,
  getNgos,
  getOverview,
  getShelters,
} from "@/lib/disastra.functions";
import { getRescueTeams, getRescueTeamUpdates } from "@/lib/rescue.functions";
import { getVolunteers, getVolunteerTasks } from "@/lib/volunteers.functions";
import { getResourceAllocations, getResourceMovements, getResources } from "@/lib/resources.functions";
import { getMyNotifications } from "@/lib/notifications.functions";
import { getReportInsightsFn, getRescueMatchesFn } from "@/lib/ai.functions";

export const overviewQuery = () =>
  queryOptions({ queryKey: ["overview"], queryFn: () => getOverview() });

export const disastersQuery = () =>
  queryOptions({ queryKey: ["disasters", "live"], queryFn: () => getDisasters() });

export const archivedDisastersQuery = () =>
  queryOptions({ queryKey: ["disasters", "archived"], queryFn: () => getArchivedDisasters() });

export const disasterDetailQuery = (id: string) =>
  queryOptions({
    queryKey: ["disasters", "detail", id],
    queryFn: () => getDisasterDetail({ data: { id } }),
  });

export const alertsQuery = () => queryOptions({ queryKey: ["alerts"], queryFn: () => getAlerts() });

export const sheltersQuery = () =>
  queryOptions({ queryKey: ["shelters"], queryFn: () => getShelters() });

export const hospitalsQuery = () =>
  queryOptions({ queryKey: ["hospitals"], queryFn: () => getHospitals() });

export const ngosQuery = () => queryOptions({ queryKey: ["ngos"], queryFn: () => getNgos() });

export const mapDataQuery = () =>
  queryOptions({ queryKey: ["map-data"], queryFn: () => getMapData() });

export const rescueTeamsQuery = () =>
  queryOptions({ queryKey: ["rescue-teams"], queryFn: () => getRescueTeams() });

export const rescueTeamUpdatesQuery = (teamId: string) =>
  queryOptions({
    queryKey: ["rescue-teams", "updates", teamId],
    queryFn: () => getRescueTeamUpdates({ data: { teamId } }),
  });

export const volunteersQuery = () =>
  queryOptions({ queryKey: ["volunteers"], queryFn: () => getVolunteers() });

export const volunteerTasksQuery = (volunteerId: string) =>
  queryOptions({
    queryKey: ["volunteers", "tasks", volunteerId],
    queryFn: () => getVolunteerTasks({ data: { volunteerId } }),
  });

export const resourcesQuery = () =>
  queryOptions({ queryKey: ["resources"], queryFn: () => getResources() });

export const resourceMovementsQuery = (resourceId: string) =>
  queryOptions({
    queryKey: ["resources", "movements", resourceId],
    queryFn: () => getResourceMovements({ data: { resourceId } }),
  });

export const resourceAllocationsQuery = (resourceId: string) =>
  queryOptions({
    queryKey: ["resources", "allocations", resourceId],
    queryFn: () => getResourceAllocations({ data: { resourceId } }),
  });

export const myNotificationsQuery = () =>
  queryOptions({ queryKey: ["notifications", "mine"], queryFn: () => getMyNotifications() });

export const reportInsightsQuery = (reportId: string) =>
  queryOptions({
    queryKey: ["ai", "report-insights", reportId],
    queryFn: () => getReportInsightsFn({ data: { reportId } }),
  });

export const rescueMatchesQuery = (disasterId: string) =>
  queryOptions({
    queryKey: ["ai", "rescue-matches", disasterId],
    queryFn: () => getRescueMatchesFn({ data: { disasterId } }),
  });
