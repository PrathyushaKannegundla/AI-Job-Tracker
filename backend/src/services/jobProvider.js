import { sampleJobs } from "../data/sampleJobs.js";
import { config } from "../config.js";

function mapAdzunaJob(job) {
  const description = job.description || "";
  const lower = `${job.title} ${description}`.toLowerCase();
  const knownSkills = [
    "React",
    "Node.js",
    "Python",
    "PyTorch",
    "TensorFlow",
    "Fastify",
    "Next.js",
    "AWS",
    "Docker",
    "SQL"
  ];

  return {
    id: String(job.id),
    title: job.title,
    company: job.company?.display_name || "Unknown Company",
    location: job.location?.display_name || "Unknown Location",
    region: job.location?.area?.join(", ") || "",
    workMode: lower.includes("remote") ? "Remote" : lower.includes("hybrid") ? "Hybrid" : "On-site",
    type: job.contract_type === "part_time" ? "Part-time" : job.contract_type === "contract" ? "Contract" : "Full-time",
    skills: knownSkills.filter((skill) => lower.includes(skill.toLowerCase())),
    description,
    postedAt: job.created || new Date().toISOString(),
    applyUrl: job.redirect_url
  };
}

export async function fetchJobs(filters = {}) {
  if (config.jobApiAppId && config.jobApiAppKey) {
    try {
      const params = new URLSearchParams({
        app_id: config.jobApiAppId,
        app_key: config.jobApiAppKey,
        results_per_page: "20",
        what: filters.role || "software engineer",
        "content-type": "application/json"
      });

      if (filters.location) {
        params.set("where", filters.location);
      }

      const response = await fetch(
        `https://api.adzuna.com/v1/api/jobs/${config.jobApiCountry}/search/1?${params.toString()}`
      );

      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data.results) && data.results.length) {
          return data.results.map(mapAdzunaJob);
        }
      }
    } catch {
      return sampleJobs;
    }
  }

  return sampleJobs;
}

export function applyFilters(jobs, filters = {}) {
  return jobs.filter((job) => {
    if (filters.role && !`${job.title} ${job.description}`.toLowerCase().includes(filters.role.toLowerCase())) {
      return false;
    }

    if (filters.skills?.length) {
      const jobSkills = job.skills.map((skill) => skill.toLowerCase());
      const wanted = filters.skills.map((skill) => skill.toLowerCase());
      if (!wanted.some((skill) => jobSkills.includes(skill))) return false;
    }

    if (filters.jobType && filters.jobType !== "Any" && job.type !== filters.jobType) return false;
    if (filters.workMode && filters.workMode !== "Any" && job.workMode !== filters.workMode) return false;

    if (filters.location) {
      const haystack = `${job.location} ${job.region}`.toLowerCase();
      if (!haystack.includes(filters.location.toLowerCase())) return false;
    }

    if (filters.datePosted && filters.datePosted !== "Any time") {
      const now = Date.now();
      const posted = new Date(job.postedAt).getTime();
      const diff = now - posted;
      const limits = {
        "Last 24 hours": 24 * 60 * 60 * 1000,
        "Last week": 7 * 24 * 60 * 60 * 1000,
        "Last month": 30 * 24 * 60 * 60 * 1000
      };
      if (diff > limits[filters.datePosted]) return false;
    }

    if (filters.matchScore === "High" && (job.matchScore || 0) <= 70) return false;
    if (filters.matchScore === "Medium") {
      const score = job.matchScore || 0;
      if (score < 40 || score > 70) return false;
    }

    return true;
  });
}
