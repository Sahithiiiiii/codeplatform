import { apiRedis } from "./redis.js";
export { CACHE_KEYS } from "./cachekeys.js";

function isCacheEnabled(): boolean {
  return process.env.CACHE_ENABLED !== "false";
}

export async function cacheGetJson<T>(key: string): Promise<T | null> {
  if (!isCacheEnabled()) return null;
  try {
    const raw = await apiRedis.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (error) {
    console.warn(`Cache GET failed for ${key}:`, error instanceof Error ? error.message : error);
    return null;
  }
}

export async function cacheSetJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  if (!isCacheEnabled()) return;
  try {
    await apiRedis.set(key, JSON.stringify(value), "EX", Math.max(1, Math.floor(ttlSeconds)));
  } catch (error) {
    console.warn(`Cache SET failed for ${key}:`, error instanceof Error ? error.message : error);
  }
}

export async function cacheDelete(...keys: string[]): Promise<void> {
  if (!isCacheEnabled() || keys.length === 0) return;
  try {
    await apiRedis.del(...keys);
  } catch (error) {
    console.warn(`Cache DEL failed for ${keys.join(", ")}:`, error instanceof Error ? error.message : error);
  }
}

export async function cacheInvalidatePrefix(prefix: string): Promise<void> {
  if (!isCacheEnabled()) return;
  try {
    let cursor = "0";
    do {
      const [nextCursor, keys] = await apiRedis.scan(cursor, "MATCH", `${prefix}*`, "COUNT", 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        await apiRedis.del(...keys);
      }
    } while (cursor !== "0");
  } catch (error) {
    console.warn(`Cache SCAN invalidation failed for ${prefix}:`, error instanceof Error ? error.message : error);
  }
}
