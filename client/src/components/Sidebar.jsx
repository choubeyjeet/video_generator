import {
  LayoutDashboard,
  PlusCircle,
  FolderOpen,
  Settings,
  Clapperboard,
  PanelLeftClose,
} from "lucide-react";
import { NavLink } from "react-router-dom";

const menuItems = [
  { title: "Dashboard", path: "/", icon: LayoutDashboard },
  { title: "Create Video", path: "/create", icon: PlusCircle },
  { title: "My Projects", path: "/projects", icon: FolderOpen },
];

export default function Sidebar() {
  return (
    <aside className="w-64 shrink-0 bg-[#11131B] border-r border-white/5 min-h-screen p-5 flex flex-col">
      <div className="flex items-center gap-3 mb-12">
        <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center">
          <Clapperboard size={22} className="text-white" />
        </div>
        <div>
          <h1 className="text-white font-bold text-lg">AI Shorts Studio</h1>
          <p className="text-xs text-slate-500">AI Video Creator</p>
        </div>
      </div>

      <p className="text-xs uppercase text-slate-500 font-semibold mb-4">
        Workspace
      </p>

      <nav className="space-y-2">
        {menuItems.map(({ title, path, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end={path === "/"}
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition ${
                isActive
                  ? "bg-indigo-600/15 text-indigo-400 border border-indigo-500/20"
                  : "text-slate-400 hover:bg-white/5 hover:text-white"
              }`
            }
          >
            <Icon size={19} />
            {title}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto border-t border-white/5 pt-5">
        <NavLink
          to="/settings"
          className="flex items-center gap-3 text-slate-400 hover:text-white px-4 py-3"
        >
          <Settings size={19} />
          Settings
        </NavLink>
        <div className="mt-5 flex items-center gap-3 px-3">
          <div className="w-9 h-9 rounded-full bg-indigo-500/20 flex items-center justify-center text-indigo-300 font-bold">
            AI
          </div>
          <div>
            <p className="text-sm text-white">Creator</p>
            <p className="text-xs text-slate-500">Workspace</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
