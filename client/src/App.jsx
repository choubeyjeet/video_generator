import { BrowserRouter, Routes, Route } from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
import Dashboard from "./pages/Dashboard";
import CreateVideo from "./pages/CreateVideo";
import SceneEditor from "./pages/SceneEditor";
import Projects from "./pages/Projects";
import VideoGeneration from "./pages/VideoGeneration";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/create" element={<CreateVideo />} />
          <Route path="/scene-editor/:projectId" element={<SceneEditor />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/video/:projectId" element={<VideoGeneration />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
