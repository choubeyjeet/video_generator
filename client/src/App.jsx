import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
import { Toaster } from "react-hot-toast";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const CreateVideo = lazy(() => import("./pages/CreateVideo"));
const SceneEditor = lazy(() => import("./pages/SceneEditor"));
const Projects = lazy(() => import("./pages/Projects"));
const VideoGeneration = lazy(() => import("./pages/VideoGeneration"));
const YoutubeStudio = lazy(() => import("./pages/YoutubeStudio"));
const Settings = lazy(() => import("./pages/Settings"));
const Advanced = lazy(() => import("./pages/Advanced"));

export default function App() {
  return (
    <BrowserRouter>
      <Toaster position="bottom-right" toastOptions={{ duration: 4000, style: { background: "var(--surface)", color: "var(--copy)", border: "1px solid var(--line)" }, success: { iconTheme: { primary: "#22C58B", secondary: "var(--surface)" } }, error: { iconTheme: { primary: "#F05265", secondary: "var(--surface)" } } }} />
      <Suspense fallback={<main className="grid min-h-screen place-items-center bg-[#0B0D14] text-sm text-slate-400">Loading workspace…</main>}>
        <Routes>
          <Route element={<MainLayout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/create" element={<CreateVideo />} />
            <Route path="/scene-editor/:projectId" element={<SceneEditor />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/video/:projectId" element={<VideoGeneration />} />
            <Route path="/youtube-studio" element={<YoutubeStudio />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/advanced" element={<Advanced />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
