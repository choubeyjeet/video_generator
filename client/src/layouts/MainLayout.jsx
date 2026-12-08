import { Outlet } from "react-router-dom";
import Sidebar from "../components/Sidebar";

export default function MainLayout() {
  return (
    <div className="min-h-screen bg-[#0B0D14] flex">
      <Sidebar />

      <main className="flex-1 min-w-0">
        <Outlet />
      </main>
    </div>
  );
}
