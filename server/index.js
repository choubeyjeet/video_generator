import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config();
const { default: videoRoutes } = await import("./routes/videoRoutes.js");

const app = express();
const serverDirectory = path.dirname(fileURLToPath(import.meta.url));

const allowedOrigins = ["http://localhost:5173", "http://127.0.0.1:5173"];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without an origin (e.g. curl/Postman)
      const localRenderOrigin = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin || "");
      if (!origin || allowedOrigins.includes(origin) || localRenderOrigin) {
        return callback(null, true);
      }

      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

app.use(express.json({ limit: "1mb" }));
app.use("/uploads", express.static(path.join(serverDirectory, "storage"), { fallthrough: false, maxAge: "1d" }));
app.use("/renders", express.static(path.join(serverDirectory, "storage", "renders"), { fallthrough: false, maxAge: "1d" }));

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "AI Shorts Studio API is running!",
  });
});

app.use("/api/videos", videoRoutes);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
