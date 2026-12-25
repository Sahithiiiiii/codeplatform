import assert from "node:assert/strict";
import test from "node:test";

import {
  buildAiRecsCacheKey,
  buildRecommendationPrompt,
  parseAiCoachingPayload
} from "../src/services/airecommendationservice.js";

test("parseAiCoachingPayload validates clean JSON and markdown-wrapped JSON", () => {
  const valid = parseAiCoachingPayload(
    '```json\n{"weeklyFocus":"Focus on Dynamic Programming fundamentals this week.","items":[{"problemId":"11111111-1111-4111-8111-111111111111","reason":"Targets your DP weakness.","studyTip":"Define the state transition clearly."}]}\n```'
  );
  assert.equal(valid.success, true);

  const invalid = parseAiCoachingPayload(
    '{"weeklyFocus":"short","items":[{"problemId":"not-a-uuid","reason":"ok","studyTip":"tip"}]}'
  );
  assert.equal(invalid.success, false);
});

test("buildRecommendationPrompt includes only provided topic stats and problem IDs", () => {
  const prompt = buildRecommendationPrompt({
    topicStats: [
      { name: "Dynamic Programming", attempts: 4, acceptedCount: 0, wrongAnswerCount: 3, acceptanceRate: 0, proficiency: "WEAK" }
    ],
    recentVerdicts: { WRONG_ANSWER: 3, TIME_LIMIT_EXCEEDED: 1 },
    prerequisiteGaps: [{ topic: "Dynamic Programming", needsPrerequisite: "Arrays" }],
    recommendations: [
      {
        problem: {
          id: "22222222-2222-4222-8222-222222222222",
          title: "Climbing Stairs",
          slug: "climbing-stairs",
          difficulty: "EASY",
          topics: [{ id: "33333333-3333-4333-8333-333333333333", name: "Dynamic Programming", slug: "dynamic-programming" }]
        },
        category: "WEAK_TOPIC",
        matchedTopic: "Dynamic Programming",
        score: 95,
        reason: "Targets weak DP topic."
      }
    ]
  });

  assert.match(prompt, /Dynamic Programming/);
  assert.match(prompt, /TIME_LIMIT_EXCEEDED/);
  assert.match(prompt, /needsPrerequisite/);
  assert.match(prompt, /22222222-2222-4222-8222-222222222222/);
  assert.match(prompt, /Climbing Stairs/);
});

test("buildAiRecsCacheKey is deterministic and namespaced", () => {
  assert.equal(
    buildAiRecsCacheKey("user-123", 6),
    "cj:cache:recs:ai:user-123:6"
  );
});
