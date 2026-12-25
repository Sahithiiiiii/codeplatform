import http from "k6/http";
import { check, sleep } from "k6";

// Scenario 3: Execution burst validating queue admission control (201/202 or 429 with Retry-After).
// Usage: k6 run -e BASE_URL=http://localhost:5000 -e TOKEN=<jwt> -e PROBLEM_ID=<uuid> loadtest/scenario3-execution-burst.js
const BASE_URL = __ENV.BASE_URL || "http://localhost:5000";
const TOKEN = __ENV.TOKEN || "";
const PROBLEM_ID = __ENV.PROBLEM_ID || "";

export const options = {
  scenarios: {
    burst: {
      executor: "ramping-arrival-rate",
      startRate: 5,
      timeUnit: "1s",
      preAllocatedVUs: 50,
      maxVUs: 200,
      stages: [
        { duration: "30s", target: 40 },
        { duration: "1m", target: 80 },
        { duration: "30s", target: 0 }
      ]
    }
  },
  thresholds: {
    http_req_duration: ["p(95)<1500"]
  }
};

export default function () {
  if (!TOKEN) {
    sleep(1);
    return;
  }

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${TOKEN}`
  };

  const payload = PROBLEM_ID
    ? JSON.stringify({ problemId: PROBLEM_ID, language: "PYTHON", sourceCode: "print('ok')\n" })
    : JSON.stringify({ language: "PYTHON", sourceCode: "print('ok')\n", stdin: "" });
  const endpoint = PROBLEM_ID ? "/api/submissions" : "/api/runs";

  const res = http.post(`${BASE_URL}${endpoint}`, payload, { headers });
  check(res, {
    "accepted or shed cleanly": (r) => r.status === 201 || r.status === 202 || r.status === 429 || r.status === 503,
    "retry-after present on 429": (r) => r.status !== 429 || Boolean(r.headers["Retry-After"])
  });

  sleep(0.5);
}
