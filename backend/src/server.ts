
import express from "express";
import cors from "cors";
import healthRoutes from "./routes/healthroutes.js";
import {prisma} from "./config/prisma.js";

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/health", healthRoutes);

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
