"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { BellIcon, CheckIcon, ExternalLinkIcon } from "@/components/ui/icons";
import { Badge } from "@/components/ui/badge";
import {
  listNotifications,
  getUnreadCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "./notifications-service";
import type { NotificationItem } from "./notifications-types";

export function NotificationBell() {
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchUnread = useCallback(async () => {
    try {
      const cnt = await getUnreadCount();
      setUnreadCount(cnt);
    } catch {
      // Ignore background poll errors
    }
  }, []);

  useEffect(() => {
    fetchUnread();
    const interval = setInterval(fetchUnread, 30000);
    return () => clearInterval(interval);
  }, [fetchUnread]);

  const fetchList = async () => {
    try {
      setLoading(true);
      const res = await listNotifications(1, 10);
      setNotifications(res.items);
      setUnreadCount(res.unread_count);
    } catch {
      // Ignore list fetch errors
    } finally {
      setLoading(false);
    }
  };

  const toggleOpen = () => {
    if (!isOpen) {
      fetchList();
    }
    setIsOpen(!isOpen);
  };

  const handleMarkAsRead = async (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      await markNotificationAsRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // Ignore error
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      // Ignore error
    }
  };

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative inline-block text-left" ref={containerRef}>
      <button
        type="button"
        onClick={toggleOpen}
        className="relative p-2 rounded-full text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900"
        title="Notifications"
        aria-label="View notifications"
      >
        <BellIcon size={18} />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[9px] font-bold text-white shadow-xs">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-lg bg-white border border-slate-200 shadow-xl z-50 overflow-hidden font-sans">
          <div className="p-3 border-b border-slate-100 flex items-center justify-between bg-slate-50">
            <div className="flex items-center gap-2">
              <span className="font-bold text-xs text-slate-900">Notifications</span>
              {unreadCount > 0 && (
                <Badge variant="warning" size="sm">
                  {unreadCount} unread
                </Badge>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-[11px] text-slate-500 hover:text-slate-900 font-medium transition-colors"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
            {loading ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No notifications right now.
              </div>
            ) : (
              notifications.map((item) => {
                const targetHref =
                  item.related_entity_type === "attempt" && item.related_entity_id
                    ? `/student/results/${item.related_entity_id}`
                    : null;

                return (
                  <div
                    key={item.id}
                    className={`p-3 text-xs transition-colors flex items-start justify-between gap-3 ${
                      !item.is_read ? "bg-indigo-50/40" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="space-y-1 pr-1 flex-1">
                      <div className="flex items-center gap-2">
                        {!item.is_read && (
                          <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 shrink-0" />
                        )}
                        <span className="font-semibold text-slate-900 text-xs">{item.title}</span>
                      </div>
                      <p className="text-slate-600 text-[11px] leading-relaxed">{item.message}</p>
                      <div className="flex items-center gap-3 pt-1">
                        <span className="text-[10px] text-slate-400 font-mono">
                          {new Date(item.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        {targetHref && (
                          <Link
                            href={targetHref}
                            onClick={() => {
                              handleMarkAsRead(item.id);
                              setIsOpen(false);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-800"
                          >
                            <span>View Result</span>
                            <ExternalLinkIcon size={10} />
                          </Link>
                        )}
                      </div>
                    </div>

                    {!item.is_read && (
                      <button
                        type="button"
                        onClick={(e) => handleMarkAsRead(item.id, e)}
                        className="text-slate-400 hover:text-slate-700 p-1 rounded transition-colors shrink-0"
                        title="Mark as read"
                        aria-label="Mark notification as read"
                      >
                        <CheckIcon size={14} />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
