export const CACHE_KEYS = {
  publicProblem: (id: string) => `cj:cache:problem:public:${id}`,
  publishedAssessments: "cj:cache:assessments:published",
  topicsList: "cj:cache:topics:all"
} as const;
