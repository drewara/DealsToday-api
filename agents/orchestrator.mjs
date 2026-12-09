import { runResearchAgent } from "./researchAgent.mjs";
import { runComparisonAgent } from "./comparisonAgent.mjs";
import { runCriticAgent } from "./criticAgent.mjs";

const MAX_REVISIONS = 1;

export async function runAgentOrchestrator(
  query,
  products,
  onProgress = () => {}
) {
  console.log("[Orchestrator] Starting multi-agent collaboration...");

  const startedAt = Date.now();
  const activity = [];
  let revisions = 0;

  function report(agent, status, message) {
    const event = {
      agent,
      status,
      message,
      timestamp: new Date().toISOString(),
    };

    activity.push(event);

    console.log(`[${agent}] ${message}`);

    onProgress(event);
  }

  // STEP 1: Research Agent
  report(
    "Research Agent",
    "working",
    "Researching and filtering product listings."
  );

  const research = await runResearchAgent(query, products);

  report(
    "Research Agent",
    "completed",
    `Identified ${research.totalRelevant} relevant products.`
  );

  // Stop if no relevant products were found.
  if (research.relevantProducts.length === 0) {
    return {
      summary: research.summary,
      groups: [],
      approved: false,
      status: "no_results",
      revisions,
      research,
      critic: null,
      activity,
      duration: Date.now() - startedAt,
    };
  }

  // STEP 2: Comparison Agent
  report(
    "Comparison Agent",
    "working",
    "Comparing products and identifying the best offers."
  );

  let comparison = await runComparisonAgent(query, research);

  report(
    "Comparison Agent",
    "completed",
    `Created ${comparison.groups.length} product groups.`
  );

  // STEP 3: Critic Agent
  report(
    "Critic Agent",
    "working",
    "Reviewing recommendations for accuracy."
  );

  let critic = await runCriticAgent(
    query,
    research,
    comparison
  );

  report(
    "Critic Agent",
    critic.approved ? "completed" : "revision_requested",
    critic.summary
  );

  // STEP 4: Collaboration and feedback loop
  while (!critic.approved && revisions < MAX_REVISIONS) {
    revisions++;

    report(
      "Orchestrator",
      "revising",
      `Starting revision ${revisions} of ${MAX_REVISIONS}.`
    );

    report(
      "Comparison Agent",
      "working",
      "Revising recommendations using Critic Agent feedback."
    );

    comparison = await runComparisonAgent(
      query,
      research,
      {
        feedback: critic.feedback,
        previousComparison: comparison,
      }
    );

    report(
      "Comparison Agent",
      "completed",
      "Revised recommendations are ready for review."
    );

    report(
      "Critic Agent",
      "working",
      "Reviewing the revised recommendations."
    );

    critic = await runCriticAgent(
      query,
      research,
      comparison
    );

    report(
      "Critic Agent",
      critic.approved ? "completed" : "revision_requested",
      critic.summary
    );
  }

  // STEP 5: Final results
  const approved = critic.approved;

  report(
    "Orchestrator",
    approved ? "completed" : "unapproved",
    approved
      ? "All agents have completed their work."
      : "Revision limit reached. Recommendations could not be approved."
  );

  return {
    summary: approved
      ? comparison.summary
      : "The agents could not confidently approve the recommendations. Try a more specific search.",

    groups: approved ? comparison.groups : [],

    approved,
    status: approved ? "completed" : "unapproved",
    revisions,
    research,
    critic,
    activity,
    duration: Date.now() - startedAt,
  };
}