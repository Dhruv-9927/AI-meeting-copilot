import Link from "next/link";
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
  return (
    <aside className="min-h-screen w-64 shrink-0 border-r bg-white p-5 text-neutral-900">

      <h1 className="mb-10 text-xl font-bold">
        Meeting Copilot
      </h1>

      <nav className="space-y-2">
        {navigation.map((item) => (
          <Link
            key={item.name}
            href={item.href}
            className="flex items-center gap-3 rounded-lg p-3 hover:bg-neutral-100"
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