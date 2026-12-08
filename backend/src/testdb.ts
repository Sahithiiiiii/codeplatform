import { prisma } from "./config/prisma.js";
async function testDatabase() {
    try {
        await prisma.$connect();
        const res=await prisma.$queryRaw `SELECT current_database()`;
        console.log("Database created successfully");
        console.log(res)
    }
    catch(error)
    {
        console.log("datbase failed",error);
        process.exitCode=1;

    }
    finally {
        await prisma.$disconnect();
    }
}
testDatabase();
