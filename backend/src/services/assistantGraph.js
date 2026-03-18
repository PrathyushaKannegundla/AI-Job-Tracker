import { Annotation, StateGraph, START, END } from "@langchain/langgraph";
import { ChatOpenAI } from "@langchain/openai";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { z } from "zod";
import { config } from "../config.js";

const filterSchema = z.object({
  role: z.string(),
  skills: z.array(z.string()),
  datePosted: z.enum(["Last 24 hours", "Last week", "Last month", "Any time"]),
  jobType: z.enum(["Full-time", "Part-time", "Contract", "Internship", "Any"]),
  workMode: z.enum(["Remote", "Hybrid", "On-site", "Any"]),
  location: z.string(),
  matchScore: z.enum(["High", "Medium", "All"])
});

const AssistantState = Annotation.Root({
  message: Annotation,
  intent: Annotation,
  reply: Annotation,
  filters: Annotation,
  currentFilters: Annotation
});

function heuristicRoute(message) {
  const lower = message.toLowerCase();
  if (lower.includes("where can i see my applications") || lower.includes("how do i upload")) {
    return "help";
  }
  if (lower.includes("show") || lower.includes("filter") || lower.includes("clear")) {
    return "filter";
  }
  return "search";
}

async function detectIntent(state) {
  if (!config.openAIApiKey) {
    return { ...state, intent: heuristicRoute(state.message) };
  }

  const model = new ChatOpenAI({
    apiKey: config.openAIApiKey,
    model: "gpt-4o-mini",
    temperature: 0
  });

  const response = await model.invoke([
    new SystemMessage("Classify the request as one of: search, filter, help. Return just the single word."),
    new HumanMessage(state.message)
  ]);

  const intent = String(response.content).trim().toLowerCase();
  return { ...state, intent: ["search", "filter", "help"].includes(intent) ? intent : "help" };
}

function deriveFilters(message, currentFilters) {
  const next = { ...currentFilters };
  const lower = message.toLowerCase();

  if (lower.includes("clear all filters")) {
    return {
      role: "",
      skills: [],
      datePosted: "Any time",
      jobType: "Any",
      workMode: "Any",
      location: "",
      matchScore: "All"
    };
  }

  if (lower.includes("remote")) next.workMode = "Remote";
  if (lower.includes("hybrid")) next.workMode = "Hybrid";
  if (lower.includes("on-site") || lower.includes("onsite")) next.workMode = "On-site";
  if (lower.includes("last 24 hours")) next.datePosted = "Last 24 hours";
  if (lower.includes("this week") || lower.includes("last week")) next.datePosted = "Last week";
  if (lower.includes("last month")) next.datePosted = "Last month";
  if (lower.includes("full-time")) next.jobType = "Full-time";
  if (lower.includes("part-time")) next.jobType = "Part-time";
  if (lower.includes("contract")) next.jobType = "Contract";
  if (lower.includes("internship")) next.jobType = "Internship";
  if (lower.includes("high match")) next.matchScore = "High";
  if (lower.includes("medium match")) next.matchScore = "Medium";

  const cityMatches = ["bangalore", "hyderabad", "chennai", "mumbai", "pune", "delhi", "kolkata"];
  const city = cityMatches.find((item) => lower.includes(item));
  if (city) next.location = city;

  const skills = ["react", "node.js", "python", "pytorch", "tensorflow", "fastify", "next.js"];
  const selectedSkills = skills.filter((skill) => lower.includes(skill));
  if (selectedSkills.length) {
    next.skills = selectedSkills.map((skill) => {
      if (skill === "node.js") return "Node.js";
      if (skill === "next.js") return "Next.js";
      if (skill === "pytorch") return "PyTorch";
      if (skill === "tensorflow") return "TensorFlow";
      return skill.charAt(0).toUpperCase() + skill.slice(1);
    });
  }

  if (lower.includes("frontend")) next.role = "frontend";
  if (lower.includes("backend")) next.role = "backend";
  if (lower.includes("ml engineer")) next.role = "ML engineer";
  if (lower.includes("react developer")) next.role = "React developer";

  return filterSchema.parse({
    role: next.role ?? "",
    skills: next.skills ?? [],
    datePosted: next.datePosted ?? "Any time",
    jobType: next.jobType ?? "Any",
    workMode: next.workMode ?? "Any",
    location: next.location ?? "",
    matchScore: next.matchScore ?? "All"
  });
}

async function handleFilter(state) {
  return {
    ...state,
    filters: deriveFilters(state.message, state.currentFilters),
    reply: "I updated the job feed filters to match your request."
  };
}

async function handleSearch(state) {
  return {
    ...state,
    filters: deriveFilters(state.message, state.currentFilters),
    reply: "I refined the feed using your search intent and kept the matching scores visible."
  };
}

async function handleHelp(state) {
  const lower = state.message.toLowerCase();
  let reply = "You can search jobs, update filters, upload a resume from the profile card, and track applications in the Applications tab.";
  if (lower.includes("applications")) {
    reply = "Open the Applications tab in the top navigation to see all applied roles and each status timeline.";
  } else if (lower.includes("resume")) {
    reply = "Use the resume card near the top of the dashboard to upload or replace your PDF or TXT resume.";
  } else if (lower.includes("matching")) {
    reply = "Job matching compares your resume against each role using LangChain scoring, then surfaces a score and explanation on every card.";
  }
  return { ...state, reply };
}

export async function runAssistantGraph({ message, currentFilters }) {
  const graph = new StateGraph(AssistantState)
    .addNode("detectIntent", detectIntent)
    .addNode("filter", handleFilter)
    .addNode("search", handleSearch)
    .addNode("help", handleHelp)
    .addEdge(START, "detectIntent")
    .addConditionalEdges("detectIntent", (state) => state.intent, {
      filter: "filter",
      search: "search",
      help: "help"
    })
    .addEdge("filter", END)
    .addEdge("search", END)
    .addEdge("help", END)
    .compile();

  return graph.invoke({
    message,
    currentFilters,
    filters: currentFilters
  });
}
