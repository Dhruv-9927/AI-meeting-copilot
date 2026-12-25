"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import LogoutButton from "./logout-button";
import UserProfile from "./user-profile";

import {
  LayoutDashboard,
  Mic,
  ListTodo,
  MessageSquare,
  Settings,
} from "lucide-react";

const navigation = [
  { name: "Overview", href: "/", icon: LayoutDashboard },
  { name: "Meetings", href: "/meetings", icon: Mic },
  { name: "My Tasks", href: "/tasks", icon: ListTodo },
  { name: "Ask AI", href: "/ask", icon: MessageSquare },
  { name: "Settings", href: "/settings", icon: Settings },
];

export default function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="app-sidebar">
      <Link className="brand" href="/">
        ◉ Meeting Copilot<span>CONVERSATION TO COMMITMENT</span>
      </Link>

      <nav className="space-y-2">
        {navigation.map((item) => (
          <Link
            key={item.name}
            href={item.href}
            className={
              "nav-link " +
              ((
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href)
              )
                ? "selected"
                : "")
            }
            aria-current={
              (
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href)
              )
                ? "page"
                : undefined
            }
          >
            <item.icon size={20} />
            <span>{item.name}</span>
          </Link>
        ))}
      </nav>
      <div className="mt-auto space-y-3 pt-6">
        <UserProfile />
        <LogoutButton />
      </div>
    </aside>
  );
}
