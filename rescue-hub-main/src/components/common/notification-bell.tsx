import * as React from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { myNotificationsQuery } from "@/lib/queries";
import { markAllNotificationsReadFn, markNotificationReadFn } from "@/lib/notifications.functions";
import type { Notification } from "@/types/notifications";

export function NotificationBell() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data } = useQuery({ ...myNotificationsQuery(), enabled: Boolean(user) });
  const markRead = useServerFn(markNotificationReadFn);
  const markAllRead = useServerFn(markAllNotificationsReadFn);

  React.useEffect(() => {
    if (!user) return undefined;

    const channel = supabase
      .channel(`notifications-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: ["notifications", "mine"] });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user, queryClient]);

  const markReadMutation = useMutation({
    mutationFn: (id: string) => markRead({ data: { id } }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["notifications", "mine"] }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => markAllRead(),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["notifications", "mine"] }),
  });

  if (!user) return null;

  const notifications = data ?? [];
  const unreadCount = notifications.filter((item) => !item.read).length;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
          <Bell aria-hidden="true" className="size-4" />
          {unreadCount > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 grid size-4 place-items-center rounded-full bg-critical text-[10px] font-semibold text-white">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <span className="text-sm font-semibold text-foreground">Notifications</span>
          {unreadCount > 0 ? (
            <Button
              size="sm"
              variant="ghost"
              className="h-auto px-1.5 py-1 text-xs"
              disabled={markAllMutation.isPending}
              onClick={() => markAllMutation.mutate()}
            >
              Mark all read
            </Button>
          ) : null}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {notifications.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">You're all caught up.</p>
          ) : (
            <ul className="divide-y divide-border">
              {notifications.map((item) => (
                <NotificationRow
                  key={item.id}
                  notification={item}
                  onOpen={() => {
                    if (!item.read) markReadMutation.mutate(item.id);
                  }}
                />
              ))}
            </ul>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NotificationRow({ notification, onOpen }: { notification: Notification; onOpen: () => void }) {
  const content = (
    <div className={`px-3 py-2.5 text-sm ${notification.read ? "" : "bg-primary/5"}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="font-medium text-foreground">{notification.title}</p>
        {!notification.read ? (
          <span aria-hidden="true" className="mt-1 size-1.5 shrink-0 rounded-full bg-primary" />
        ) : null}
      </div>
      {notification.message ? (
        <p className="mt-0.5 text-xs text-muted-foreground">{notification.message}</p>
      ) : null}
      <p className="mt-1 text-[11px] text-muted-foreground">
        {new Date(notification.created_at).toLocaleString()}
      </p>
    </div>
  );

  if (notification.link_path) {
    return (
      <li>
        <Link to={notification.link_path} onClick={onOpen} className="block hover:bg-muted/50">
          {content}
        </Link>
      </li>
    );
  }

  return (
    <li>
      <button type="button" onClick={onOpen} className="block w-full text-left hover:bg-muted/50">
        {content}
      </button>
    </li>
  );
}
