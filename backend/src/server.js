import Fastify from "fastify";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import { config } from "./config.js";
import { readDb, updateDb } from "./services/store.js";
import { extractResumeText, summarizeResume } from "./services/resumeService.js";
import { fetchJobs, applyFilters } from "./services/jobProvider.js";
import { scoreJobsAgainstResume } from "./services/matchingService.js";
import { runAssistantGraph } from "./services/assistantGraph.js";

const app = Fastify({ logger: true });

await app.register(cors, { origin: true });
await app.register(multipart);

function getUserByToken(token, db) {
  if (token !== "demo-session-token") return null;
  return db.users.find((user) => user.email === "test@gmail.com") || null;
}

app.get("/api/health", async () => ({ ok: true }));

app.post("/api/auth/login", async (request, reply) => {
  const { email, password } = request.body;
  if (email === "test@gmail.com" && password === "test@123") {
    return { token: "demo-session-token", user: { id: "user-1", email } };
  }

  reply.code(401);
  return { message: "Invalid credentials" };
});

app.get("/api/profile", async (request, reply) => {
  const db = await readDb();
  const user = getUserByToken(request.headers.authorization?.replace("Bearer ", ""), db);
  if (!user) {
    reply.code(401);
    return { message: "Unauthorized" };
  }

  return {
    id: user.id,
    email: user.email,
    resume: user.resume
      ? {
          filename: user.resume.filename,
          uploadedAt: user.resume.uploadedAt,
          preview: user.resume.preview,
          skills: user.resume.skills
        }
      : null
  };
});

app.post("/api/profile/resume", async (request, reply) => {
  const db = await readDb();
  const user = getUserByToken(request.headers.authorization?.replace("Bearer ", ""), db);
  if (!user) {
    reply.code(401);
    return { message: "Unauthorized" };
  }

  const { filename, mimeType, base64 } = request.body;
  const resumeText = await extractResumeText({ filename, mimeType, base64 });
  const summary = summarizeResume(resumeText);

  await updateDb((draft) => {
    const target = draft.users.find((item) => item.id === user.id);
    target.resume = {
      filename,
      mimeType,
      text: summary.text,
      preview: summary.preview,
      skills: summary.skills,
      uploadedAt: new Date().toISOString()
    };
    draft.resumeVersion = (draft.resumeVersion || 0) + 1;
    return draft;
  });

  return {
    message: "Resume uploaded",
    resume: {
      filename,
      preview: summary.preview,
      skills: summary.skills
    }
  };
});

app.get("/api/jobs", async (request, reply) => {
  const db = await readDb();
  const user = getUserByToken(request.headers.authorization?.replace("Bearer ", ""), db);
  if (!user) {
    reply.code(401);
    return { message: "Unauthorized" };
  }

  const filters = {
    role: request.query.role || "",
    skills: request.query.skills ? String(request.query.skills).split(",").filter(Boolean) : [],
    datePosted: request.query.datePosted || "Any time",
    jobType: request.query.jobType || "Any",
    workMode: request.query.workMode || "Any",
    location: request.query.location || "",
    matchScore: request.query.matchScore || "All"
  };
  const jobs = await fetchJobs(filters);
  const scored = await scoreJobsAgainstResume(jobs, user.resume?.text || "");

  return {
    jobs: applyFilters(scored, filters),
    bestMatches: scored.slice(0, 8)
  };
});

app.get("/api/applications", async (request, reply) => {
  const db = await readDb();
  const user = getUserByToken(request.headers.authorization?.replace("Bearer ", ""), db);
  if (!user) {
    reply.code(401);
    return { message: "Unauthorized" };
  }

  return {
    applications: db.applications
      .filter((item) => item.userId === user.id)
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
  };
});

app.post("/api/applications/confirm", async (request, reply) => {
  const db = await readDb();
  const user = getUserByToken(request.headers.authorization?.replace("Bearer ", ""), db);
  if (!user) {
    reply.code(401);
    return { message: "Unauthorized" };
  }

  const { job, response } = request.body;
  if (response === "No, just browsing") {
    return { saved: false };
  }

  let savedApplication;
  await updateDb((draft) => {
    const existing = draft.applications.find(
      (item) => item.userId === user.id && item.jobId === job.id
    );
    const now = new Date().toISOString();

    if (existing) {
      existing.status = existing.status || "Applied";
      existing.updatedAt = now;
      existing.timeline.push({
        status: response === "Applied Earlier" ? "Applied Earlier confirmed" : "Applied",
        timestamp: now
      });
      savedApplication = existing;
    } else {
      const created = {
        id: `application-${draft.applications.length + 1}`,
        userId: user.id,
        jobId: job.id,
        jobTitle: job.title,
        company: job.company,
        location: job.location,
        status: "Applied",
        updatedAt: now,
        timeline: [
          {
            status: response === "Applied Earlier" ? "Applied Earlier" : "Applied",
            timestamp: now
          }
        ]
      };
      draft.applications.push(created);
      savedApplication = created;
    }

    return draft;
  });

  return { saved: true, application: savedApplication };
});

app.patch("/api/applications/:id/status", async (request, reply) => {
  const db = await readDb();
  const user = getUserByToken(request.headers.authorization?.replace("Bearer ", ""), db);
  if (!user) {
    reply.code(401);
    return { message: "Unauthorized" };
  }

  const { status } = request.body;
  let updated = null;

  await updateDb((draft) => {
    const record = draft.applications.find(
      (item) => item.id === request.params.id && item.userId === user.id
    );
    if (!record) return draft;
    const now = new Date().toISOString();
    record.status = status;
    record.updatedAt = now;
    record.timeline.push({ status, timestamp: now });
    updated = record;
    return draft;
  });

  if (!updated) {
    reply.code(404);
    return { message: "Application not found" };
  }

  return { application: updated };
});

app.post("/api/assistant/message", async (request, reply) => {
  const db = await readDb();
  const user = getUserByToken(request.headers.authorization?.replace("Bearer ", ""), db);
  if (!user) {
    reply.code(401);
    return { message: "Unauthorized" };
  }

  const { message, currentFilters } = request.body;
  const graphResult = await runAssistantGraph({ message, currentFilters });
  const scored = await scoreJobsAgainstResume(await fetchJobs(graphResult.filters), user.resume?.text || "");

  return {
    reply: graphResult.reply,
    filters: graphResult.filters,
    jobs: applyFilters(scored, graphResult.filters)
  };
});

app.listen({ port: config.port, host: "0.0.0.0" }).catch((error) => {
  app.log.error(error);
  process.exit(1);
});
