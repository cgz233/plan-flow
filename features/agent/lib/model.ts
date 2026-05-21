import { createOpenAI } from "@ai-sdk/openai";

const DEFAULT_AGENT_MODEL = "gpt-5.4";

export function getAgentModel() {
  const apiKey = process.env.PLANFLOW_AGENT_API_KEY || process.env.OPENAI_API_KEY;
  const baseURL = process.env.PLANFLOW_AGENT_BASE_URL || process.env.OPENAI_BASE_URL;
  const model = process.env.PLANFLOW_AGENT_MODEL || process.env.OPENAI_MODEL || DEFAULT_AGENT_MODEL;

  if (!apiKey) {
    throw new Error("PLANFLOW_AGENT_API_KEY is not configured");
  }

  const provider = createOpenAI({
    apiKey,
    baseURL,
    name: "planflow-agent",
  });

  return provider.chat(model);
}
