import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rateLimit } from "./middleware/rateLimit.js";

dotenv.config();
const { default: videoRoutes } = await import("./routes/videoRoutes.js");
const { default: youtubeRoutes } = await import("./routes/youtubeRoutes.js");
const { default: browserTestRoutes } = await import("./routes/browserTestRoutes.js");

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", process.env.TRUST_PROXY === "true");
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

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  next();
});

app.use(express.json({ limit: "1mb" }));
app.use("/api", rateLimit({ skipLoopback: true }));
app.use("/uploads", express.static(path.join(serverDirectory, "storage"), { fallthrough: false, maxAge: "1d" }));
app.use("/renders", express.static(path.join(serverDirectory, "storage", "renders"), { fallthrough: false, maxAge: "1d" }));

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "AI Shorts Studio API is running!",
  });
});

app.use("/api/videos", videoRoutes);
app.use("/api/youtube", youtubeRoutes);
app.use("/api/browser-test", browserTestRoutes);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
