import http from "k6/http";
import { check, sleep } from "k6";

// Scenario 4: Failure & recovery probe (run while restarting worker/Redis briefly).
// Usage: k6 run -e BASE_URL=http://localhost:5000 loadtest/scenario4-failure-recovery.js
const BASE_URL = __ENV.BASE_URL || "http://localhost:5000";

export const options = {
  vus: 20,
  duration: "3m",
  thresholds: {
    http_req_duration: ["p(95)<2000"]
  }
};

export default function () {
  const health = http.get(`${BASE_URL}/api/health`);
  check(health, { "health responds": (r) => r.status === 200 || r.status === 503 });

  const problems = http.get(`${BASE_URL}/api/problems?page=1&limit=10`);
  check(problems, { "problems still served": (r) => r.status === 200 || r.status === 503 });

  sleep(1);
}
