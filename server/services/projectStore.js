import fs from "node:fs/promises";
import path from "node:path";
import { storageRoot } from "../middleware/uploadMiddleware.js";

const projectsDirectory = path.join(storageRoot, "projects");
await fs.mkdir(projectsDirectory, { recursive: true });

const projectPath = (projectId) => path.join(projectsDirectory, `${projectId}.json`);

export async function saveProject(project) {
  const destination = projectPath(project.projectId);
  const temporary = `${destination}.${process.pid}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(project, null, 2), "utf8");
  await fs.rename(temporary, destination);
}

export async function getProject(projectId) {
  try {
    return JSON.parse(await fs.readFile(projectPath(projectId), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

export async function listProjects() {
  const entries = await fs.readdir(projectsDirectory, { withFileTypes: true });
  const projects = await Promise.all(entries.filter((entry) => entry.isFile() && entry.name.endsWith(".json")).map(async (entry) => {
    try {
      return JSON.parse(await fs.readFile(path.join(projectsDirectory, entry.name), "utf8"));
    } catch {
      return null;
    }
  }));
  return projects.filter(Boolean).sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
}

export async function deleteProject(projectId) {
  try {
    await fs.unlink(projectPath(projectId));
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}
