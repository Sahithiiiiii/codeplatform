
import "dotenv/config";

import { PrismaClient } from "../generated/prisma/client.js";
import { PrismaPg } from "@prisma/adapter-pg"; 
const databseURL=process.env.DATABASE_URL 
if (!databseURL) {
    throw new Error("DATABASE_URL is not defined in the environment variables.");
}
const adapter=new PrismaPg({
    connectionString: databseURL
})
export const prisma =new PrismaClient({
    adapter
})