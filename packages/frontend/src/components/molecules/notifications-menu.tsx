import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { NotificationBell } from "@/components/atoms/notification-bell";
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from "@/hooks/use-notifications";
import { notificationHref } from "@/lib/notification-link";
import { formatTimeAgo } from "@/lib/formatters";
import { cn } from "@/lib/utils";

/** The bell and its list. One copy, so every top bar pairs it with the user menu the same way. */
export function NotificationsMenu({ count }: { count?: number }) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { data: notificationsData } = useNotifications({ limit: 8 });
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const resolvedNotificationCount = count ?? notificationsData?.unreadCount ?? 0;

  useEffect(() => {
    if (!notificationsOpen) return;
    const handlePointer = (event: MouseEvent) => {
      if (notificationsRef.current && !notificationsRef.current.contains(event.target as Node)) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointer);
    return () => document.removeEventListener("mousedown", handlePointer);
  }, [notificationsOpen]);

  return (
    <div ref={notificationsRef} className="relative">
      <NotificationBell
        count={resolvedNotificationCount}
        onClick={() => setNotificationsOpen((open) => !open)}
        aria-expanded={notificationsOpen}
      />
      {notificationsOpen && (
        <div className="absolute -right-22 lg:-right-0 top-full z-50 mt-2 w-[303px] lg:w-[388px] overflow-hidden border border-[#EAEAEA] bg-white shadow-lg flex flex-col">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-gray-900">
                Notifications
              </p>
              <p className="text-xs text-gray-500">
                {resolvedNotificationCount} unread
              </p>
            </div>
            {resolvedNotificationCount > 0 && (
              <button
                type="button"
                onClick={() => markAllRead.mutate()}
                className="text-xs font-medium text-primary-500 hover:text-primary-600"
              >
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {(notificationsData?.notifications ?? []).length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-gray-500">
                No notifications yet.
              </div>
            ) : (
              notificationsData!.notifications.map((notification) => (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => {
                    if (!notification.readAt)
                      markRead.mutate(notification.id);
                    setNotificationsOpen(false);
                    navigate(notificationHref(notification));
                  }}
                  className={cn(
                    "flex w-full gap-3 px-3 py-3 text-left transition-colors hover:bg-gray-50",
                    !notification.readAt && "bg-primary-50/60",
                  )}
                >
                  <span
                    className={cn(
                      "mt-1 size-3 shrink-0 rounded-full",
                      notification.readAt
                        ? "bg-gray-200"
                        : "bg-primary-500",
                    )}
                  />
                  <span className="w-[332px] flex-1">
                    <span className="block text-caption-l font-semibold text-black">
                      {notification.title}
                    </span>
                    {notification.body && (
                      <span className="mt-0.5 block text-caption-m text-black lg-pr-0">
                        {notification.body}
                      </span>
                    )}
                    <span className="mt-4 block text-[11px] text-gray-400">
                      {formatTimeAgo(notification.createdAt)}
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
NotificationsMenu.displayName = "NotificationsMenu";
