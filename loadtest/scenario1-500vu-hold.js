import http from "k6/http";
import { check, sleep } from "k6";

// Scenario 1: 500-VU 15-minute sustained hold against read-heavy endpoints.
// Usage: k6 run -e BASE_URL=http://localhost:5000 loadtest/scenario1-500vu-hold.js
const BASE_URL = __ENV.BASE_URL || "http://localhost:5000";

export const options = {
  stages: [
    { duration: "2m", target: 500 },
    { duration: "15m", target: 500 },
    { duration: "1m", target: 0 }
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500", "p(99)<1200"]
  }
};

export default function () {
  const health = http.get(`${BASE_URL}/api/health`);
  check(health, { "health 200": (r) => r.status === 200 });

  const topics = http.get(`${BASE_URL}/api/topics`);
  check(topics, { "topics 200": (r) => r.status === 200 });

  const problems = http.get(`${BASE_URL}/api/problems?page=1&limit=20`);
  check(problems, { "problems 200": (r) => r.status === 200 });

  sleep(1);
}
