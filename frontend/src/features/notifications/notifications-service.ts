/**
 * API client service for Candidate Notifications.
 */

import { apiClient } from "@/lib/api-client";
import type {
  NotificationItem,
  PaginatedNotificationsResponse,
  UnreadCountResponse,
} from "./notifications-types";

export async function listNotifications(
  page: number = 1,
  pageSize: number = 20,
  unreadOnly: boolean = false
): Promise<PaginatedNotificationsResponse> {
  const qs = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
    unread_only: String(unreadOnly),
  }).toString();

  const res = await apiClient<PaginatedNotificationsResponse>(`/notifications?${qs}`);
  return res.data as PaginatedNotificationsResponse;
}

export async function getUnreadCount(): Promise<number> {
  const res = await apiClient<UnreadCountResponse>("/notifications/unread-count");
  return res.data?.unread_count ?? 0;
}

export async function markNotificationAsRead(notificationId: string): Promise<NotificationItem> {
  const res = await apiClient<NotificationItem>(`/notifications/${notificationId}/read`, {
    method: "PATCH",
  });
  return res.data as NotificationItem;
}

export async function markAllNotificationsAsRead(): Promise<number> {
  const res = await apiClient<{ marked_read: number }>("/notifications/mark-all-read", {
    method: "POST",
  });
  return res.data?.marked_read ?? 0;
}
