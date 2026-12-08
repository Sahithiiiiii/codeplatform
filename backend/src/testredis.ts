import {Redis} from "ioredis";

const redis = new Redis({
    host: "localhost",
    port: 6379,
    maxRetriesPerRequest: null
});

async function testRedis() {
    try {
        const result = await redis.ping();
        console.log("Redis connection successful:", result);
    } catch (error) {
        console.error("Redis connection failed:", error);
    } finally {
        await redis.quit();
    }
}

testRedis();