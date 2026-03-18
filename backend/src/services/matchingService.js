import { PromptTemplate } from "@langchain/core/prompts";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { ChatOpenAI } from "@langchain/openai";
import { config } from "../config.js";
import { extractKeywords } from "./resumeService.js";

const prompt = PromptTemplate.fromTemplate(`
You are scoring job fit for a candidate.
Resume:
{resume}

Job:
Title: {title}
Description: {description}
Skills: {skills}

Return strict JSON with keys score, matchingSkills, relevantExperience, keywordsAlignment.
Score must be a number from 0 to 100.
`);

function heuristicMatch(job, resumeText) {
  const lowerResume = resumeText.toLowerCase();
  const skillHits = job.skills.filter((skill) => lowerResume.includes(skill.toLowerCase()));
  const titleWords = job.title
    .toLowerCase()
    .split(/\W+/)
    .filter(Boolean)
    .filter((word) => lowerResume.includes(word));
  const keywordHits = [...new Set([...skillHits, ...titleWords, ...extractKeywords(resumeText)])];
  const score = Math.min(
    96,
    Math.round(skillHits.length * 18 + titleWords.length * 8 + keywordHits.length * 4 + 20)
  );

  return {
    score: Math.max(score, 18),
    matchingSkills: skillHits.slice(0, 4),
    relevantExperience: titleWords.length
      ? `Resume mentions related role terms like ${titleWords.slice(0, 3).join(", ")}.`
      : "Resume shows adjacent experience but limited direct title overlap.",
    keywordsAlignment: keywordHits.slice(0, 6).join(", ") || "General engineering alignment"
  };
}

async function llmMatch(job, resumeText) {
  const model = new ChatOpenAI({
    apiKey: config.openAIApiKey,
    model: "gpt-4o-mini",
    temperature: 0.1
  });

  const chain = prompt.pipe(model).pipe(new StringOutputParser());
  const output = await chain.invoke({
    resume: resumeText.slice(0, 5000),
    title: job.title,
    description: job.description,
    skills: job.skills.join(", ")
  });

  const parsed = JSON.parse(output);
  return {
    score: Math.max(0, Math.min(100, Number(parsed.score) || 0)),
    matchingSkills: Array.isArray(parsed.matchingSkills) ? parsed.matchingSkills : [],
    relevantExperience: parsed.relevantExperience || "",
    keywordsAlignment: parsed.keywordsAlignment || ""
  };
}

export async function scoreJobsAgainstResume(jobs, resumeText) {
  if (!resumeText?.trim()) {
    return jobs.map((job) => ({
      ...job,
      matchScore: 0,
      matchBadge: "low",
      matchExplanation: {
        matchingSkills: [],
        relevantExperience: "Upload a resume to unlock AI matching.",
        keywordsAlignment: "No resume available yet."
      }
    }));
  }

  const scored = await Promise.all(
    jobs.map(async (job) => {
      let match = heuristicMatch(job, resumeText);
      if (config.openAIApiKey) {
        try {
          match = await llmMatch(job, resumeText);
        } catch {
          match = heuristicMatch(job, resumeText);
        }
      }

      return {
        ...job,
        matchScore: match.score,
        matchBadge: match.score > 70 ? "high" : match.score >= 40 ? "medium" : "low",
        matchExplanation: {
          matchingSkills: match.matchingSkills,
          relevantExperience: match.relevantExperience,
          keywordsAlignment: match.keywordsAlignment
        }
      };
    })
  );

  return scored.sort((a, b) => b.matchScore - a.matchScore);
}
