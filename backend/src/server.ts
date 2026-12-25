
import express from "express";
import cors from "cors";
import healthRoutes from "./routes/healthroutes.js";
import {prisma} from "./config/prisma.js";
import authRoutes from "./routes/authroutes.js";
import problemRoutes from "./routes/problemroutes.js";
import assessmentRoutes from "./routes/assessmentroutes.js";
import submissionRoutes from "./routes/submissionroutes.js";
import customRunRoutes from "./routes/customrunroutes.js";
const app = express();

app.use(cors());
app.use(express.json());
  
app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/problems", problemRoutes);
app.use("/api/assessments", assessmentRoutes);
app.use("/api/submissions", submissionRoutes);
app.use("/api/runs", customRunRoutes);
const PORT = process.env.PORT || 5000;
async function startServer() {
  try {
    await prisma.$connect();
    console.log("Connected to database");
    app.listen(PORT, () => {
    console.log(`CloudJudge API running on port ${PORT}`);
    });
  }
  catch (error) {
    console.log("Failed to start server",error);
    process.exit(1);
  }
}

startServer();
