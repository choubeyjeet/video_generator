import {
  LayoutDashboard,
  PlusCircle,
  FolderOpen,
  Settings,
  Clapperboard,
  FlaskConical,
  Moon,
  Sun,
} from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";

const menuItems = [
  { title: "Dashboard", path: "/", icon: LayoutDashboard },
  { title: "Create Video", path: "/create", icon: PlusCircle },
  { title: "My Projects", path: "/projects", icon: FolderOpen },
  { title: "YouTube Studio", path: "/youtube-studio", icon: Clapperboard },
  { title: "Advanced", path: "/advanced", icon: FlaskConical },
];

export default function Sidebar() {
  const [theme, setTheme] = useState(() => localStorage.getItem("ai-shorts-theme") || "dark");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("ai-shorts-theme", theme);
  }, [theme]);

  const toggleTheme = () => setTheme((current) => current === "dark" ? "light" : "dark");

  return (
    <aside className="sticky top-0 flex h-screen w-[252px] shrink-0 flex-col overflow-hidden border-r border-white/5 bg-[#11131B] px-5 py-5">
      <div className="mb-9 flex items-center gap-3 px-1">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#7257FF] to-[#4A35C8] shadow-lg shadow-indigo-950/30">
          <Clapperboard size={22} className="text-white" />
        </div>
        <div>
          <h1 className="text-white font-bold text-[15px] tracking-tight">AI Shorts Studio</h1>
          <p className="text-[11px] text-slate-500">AI Video Creator</p>
        </div>
      </div>

      <p className="px-3 text-[10px] uppercase tracking-[0.16em] text-slate-500 font-semibold mb-3">
        Workspace
      </p>

      <nav className="space-y-1">
        {menuItems.map(({ title, path, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end={path === "/"}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[13px] font-medium transition ${
                isActive
                  ? "border border-[#7257FF]/25 bg-[#7257FF]/12 text-[#9B8AFF]"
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
          className="flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-[13px] font-medium text-slate-400 hover:bg-white/5 hover:text-white"
        >
          <Settings size={19} />
          Settings
        </NavLink>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
          className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-[13px] font-medium text-slate-400 transition hover:bg-white/5 hover:text-white"
        >
          {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
          {theme === "dark" ? "Light theme" : "Dark theme"}
        </button>
        <div className="mt-6 flex items-center gap-3 border-t border-white/5 px-3 pt-5">
          <div className="w-8 h-8 rounded-full bg-indigo-500/20 flex items-center justify-center text-xs text-indigo-300 font-bold">
            AI
          </div>
          <div>
            <p className="text-[13px] font-medium text-white">Creator</p>
            <p className="text-[11px] text-slate-500">Workspace</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
