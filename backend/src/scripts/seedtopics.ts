import "dotenv/config";
import { pgPool, prisma } from "../config/prisma.js";

const CORE_TOPICS: Array<{
  name: string;
  slug: string;
  description: string;
  prerequisites: string[];
}> = [
  { name: "Arrays", slug: "arrays", description: "Contiguous sequences, prefix sums, and in-place transformations.", prerequisites: [] },
  { name: "Strings", slug: "strings", description: "Character manipulation, parsing, and pattern matching.", prerequisites: [] },
  { name: "Hashing", slug: "hashing", description: "Hash maps and sets for O(1) average lookup and counting.", prerequisites: ["arrays"] },
  { name: "Two Pointers", slug: "two-pointers", description: "Opposite-end or fast/slow pointer traversal techniques.", prerequisites: ["arrays", "strings"] },
  { name: "Sliding Window", slug: "sliding-window", description: "Dynamic or fixed window maintenance over contiguous subarrays.", prerequisites: ["arrays", "hashing"] },
  { name: "Binary Search", slug: "binary-search", description: "Logarithmic search on sorted arrays or monotonic answer spaces.", prerequisites: ["arrays"] },
  { name: "Linked Lists", slug: "linked-lists", description: "Pointer manipulation over singly and doubly linked nodes.", prerequisites: [] },
  { name: "Stacks", slug: "stacks", description: "LIFO structures, monotonic stacks, and expression evaluation.", prerequisites: ["arrays"] },
  { name: "Queues", slug: "queues", description: "FIFO buffers, deques, and BFS level-order processing.", prerequisites: ["arrays"] },
  { name: "Trees", slug: "trees", description: "Binary trees, BSTs, traversals, and recursive aggregation.", prerequisites: ["linked-lists"] },
  { name: "Graphs", slug: "graphs", description: "BFS, DFS, topological sort, shortest paths, and connectivity.", prerequisites: ["trees", "queues"] },
  { name: "Dynamic Programming", slug: "dynamic-programming", description: "Memoization, tabulation, and optimal substructure.", prerequisites: ["arrays"] },
  { name: "Greedy", slug: "greedy", description: "Locally optimal choices that guarantee a global optimum.", prerequisites: ["arrays"] },
  { name: "Backtracking", slug: "backtracking", description: "Recursive state-space search with pruning.", prerequisites: ["arrays"] },
  { name: "Heaps", slug: "heaps", description: "Priority queues, top-k queries, and scheduling.", prerequisites: ["trees", "arrays"] },
  { name: "Tries", slug: "tries", description: "Prefix trees for dictionary and autocomplete operations.", prerequisites: ["trees", "strings"] },
  { name: "Bit Manipulation", slug: "bit-manipulation", description: "Bitwise operators, masks, and constant-space tricks.", prerequisites: [] }
];

export async function seedTopics(): Promise<{ topicsCount: number; prereqCount: number }> {
  const idBySlug = new Map<string, string>();

  for (const topic of CORE_TOPICS) {
    const row = await prisma.topic.upsert({
      where: { slug: topic.slug },
      update: { name: topic.name, description: topic.description },
      create: { name: topic.name, slug: topic.slug, description: topic.description },
      select: { id: true, slug: true }
    });
    idBySlug.set(row.slug, row.id);
  }

  let prereqCount = 0;
  for (const topic of CORE_TOPICS) {
    const topicId = idBySlug.get(topic.slug);
    if (!topicId) continue;

    for (const prereqSlug of topic.prerequisites) {
      const prerequisiteId = idBySlug.get(prereqSlug);
      if (!prerequisiteId) continue;
      await prisma.topicPrerequisite.upsert({
        where: { topicId_prerequisiteId: { topicId, prerequisiteId } },
        update: {},
        create: { topicId, prerequisiteId }
      });
      prereqCount += 1;
    }
  }

  return { topicsCount: idBySlug.size, prereqCount };
}

const isDirectRun = process.argv[1]?.includes("seedtopics");
if (isDirectRun) {
  seedTopics()
    .then(({ topicsCount, prereqCount }) => {
      console.log(`Seeded ${topicsCount} DSA topics and ${prereqCount} prerequisite links.`);
    })
    .catch((err) => {
      console.error("Failed to seed topics:", err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
      await pgPool.end();
    });
}
