import http from "k6/http";
import { check, sleep } from "k6";

// Scenario 2: Mixed authenticated load (browse, assessments, history, analytics).
// Usage: k6 run -e BASE_URL=http://localhost:5000 -e TOKEN=<jwt> loadtest/scenario2-mixed-load.js
const BASE_URL = __ENV.BASE_URL || "http://localhost:5000";
const TOKEN = __ENV.TOKEN || "";

export const options = {
  stages: [
    { duration: "1m", target: 100 },
    { duration: "5m", target: 200 },
    { duration: "1m", target: 0 }
  ],
  thresholds: {
    http_req_failed: ["rate<0.02"],
    http_req_duration: ["p(95)<800"]
  }
};

export default function () {
  const headers = TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {};

  const problems = http.get(`${BASE_URL}/api/problems?page=1&limit=20`, { headers });
  check(problems, { "problems 200": (r) => r.status === 200 });

  if (TOKEN) {
    const assessments = http.get(`${BASE_URL}/api/assessments`, { headers });
    check(assessments, { "assessments 200": (r) => r.status === 200 });

    const history = http.get(`${BASE_URL}/api/submissions?page=1&limit=10`, { headers });
    check(history, { "history 200": (r) => r.status === 200 });

    const analytics = http.get(`${BASE_URL}/api/analytics/me`, { headers });
    check(analytics, { "analytics 200": (r) => r.status === 200 });
  }

  sleep(1.5);
}
