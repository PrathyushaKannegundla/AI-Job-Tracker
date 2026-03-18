import { useEffect, useMemo, useState } from "react";
import { api } from "./api";

const defaultFilters = {
  role: "",
  skills: [],
  datePosted: "Any time",
  jobType: "Any",
  workMode: "Any",
  location: "",
  matchScore: "All"
};

const skillOptions = ["React", "Node.js", "Python", "PyTorch", "TensorFlow", "Fastify", "Next.js"];
const statusOptions = ["Applied", "Interview", "Offer", "Rejected"];

function badgeTone(score) {
  if (score > 70) return "badge high";
  if (score >= 40) return "badge medium";
  return "badge low";
}

function formatDate(value) {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("job-tracker-token") || "");
  const [credentials, setCredentials] = useState({ email: "test@gmail.com", password: "test@123" });
  const [profile, setProfile] = useState(null);
  const [filters, setFilters] = useState(defaultFilters);
  const [jobs, setJobs] = useState([]);
  const [bestMatches, setBestMatches] = useState([]);
  const [applications, setApplications] = useState([]);
  const [activeView, setActiveView] = useState("jobs");
  const [assistantOpen, setAssistantOpen] = useState(true);
  const [assistantInput, setAssistantInput] = useState("");
  const [assistantMessages, setAssistantMessages] = useState([
    {
      role: "assistant",
      content: "Ask me to filter jobs, explain the product, or find roles like 'remote frontend jobs with React'."
    }
  ]);
  const [pendingJob, setPendingJob] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    refreshAll(token, filters);
  }, [token]);

  useEffect(() => {
    if (!token) return;
    loadJobs(filters);
  }, [filters, token]);

  async function refreshAll(nextToken, nextFilters) {
    setLoading(true);
    setError("");
    try {
      const [profileData, jobsData, applicationsData] = await Promise.all([
        api.getProfile(nextToken),
        api.getJobs(nextToken, nextFilters),
        api.getApplications(nextToken)
      ]);
      setProfile(profileData);
      setJobs(jobsData.jobs);
      setBestMatches(jobsData.bestMatches);
      setApplications(applicationsData.applications);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadJobs(nextFilters) {
    try {
      const jobsData = await api.getJobs(token, nextFilters);
      setJobs(jobsData.jobs);
      setBestMatches(jobsData.bestMatches);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleLogin(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const result = await api.login(credentials);
      localStorage.setItem("job-tracker-token", result.token);
      setToken(result.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleResumeUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const base64 = await readFileAsBase64(file);
      await api.uploadResume(token, {
        filename: file.name,
        mimeType: file.type || "text/plain",
        base64
      });
      await refreshAll(token, filters);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAssistantSubmit(event) {
    event.preventDefault();
    if (!assistantInput.trim()) return;
    const message = assistantInput.trim();
    setAssistantMessages((current) => [...current, { role: "user", content: message }]);
    setAssistantInput("");

    try {
      const result = await api.assistantMessage(token, { message, currentFilters: filters });
      setFilters(result.filters);
      setJobs(result.jobs);
      setAssistantMessages((current) => [...current, { role: "assistant", content: result.reply }]);
    } catch (err) {
      setError(err.message);
    }
  }

  function launchApply(job) {
    window.open(job.applyUrl, "_blank", "noopener,noreferrer");
    setPendingJob(job);
  }

  async function confirmApplication(response) {
    if (!pendingJob) return;
    try {
      await api.confirmApplication(token, { job: pendingJob, response });
      setPendingJob(null);
      const applicationsData = await api.getApplications(token);
      setApplications(applicationsData.applications);
      setActiveView("applications");
    } catch (err) {
      setError(err.message);
    }
  }

  async function updateStatus(id, status) {
    try {
      const result = await api.updateApplicationStatus(token, id, { status });
      setApplications((current) => current.map((item) => (item.id === id ? result.application : item)));
    } catch (err) {
      setError(err.message);
    }
  }

  const topSkills = useMemo(() => {
    const values = new Set();
    bestMatches.forEach((job) => job.skills.forEach((skill) => values.add(skill)));
    return Array.from(values).slice(0, 8);
  }, [bestMatches]);

  if (!token) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <p className="eyebrow">AI-Powered Job Tracker</p>
          <h1>Track roles, score your fit, and let the assistant steer the feed.</h1>
          <form onSubmit={handleLogin}>
            <label>
              Email
              <input
                value={credentials.email}
                onChange={(event) => setCredentials((current) => ({ ...current, email: event.target.value }))}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                value={credentials.password}
                onChange={(event) => setCredentials((current) => ({ ...current, password: event.target.value }))}
              />
            </label>
            <button type="submit" disabled={loading}>
              {loading ? "Signing in..." : "Sign in with test account"}
            </button>
          </form>
          <p className="helper">Use test@gmail.com / test@123.</p>
          {error ? <p className="error-text">{error}</p> : null}
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="hero">
        <div>
          <p className="eyebrow">Smart matching + smart tracking</p>
          <h1>Find the right jobs faster and keep your application funnel tidy.</h1>
          <p className="hero-copy">
            Best matches are ranked automatically from your resume, and the assistant can update filters in real time.
          </p>
        </div>
        <div className="hero-card">
          <span>Resume</span>
          <strong>{profile?.resume?.filename || "Upload your PDF or TXT resume"}</strong>
          <p>{profile?.resume?.preview || "We extract text once and reuse it for scoring."}</p>
          <label className="upload-button">
            {profile?.resume ? "Replace Resume" : "Upload Resume"}
            <input type="file" accept=".pdf,.txt" onChange={handleResumeUpload} />
          </label>
        </div>
      </header>

      <nav className="nav-tabs">
        <button className={activeView === "jobs" ? "active" : ""} onClick={() => setActiveView("jobs")}>
          Jobs
        </button>
        <button className={activeView === "applications" ? "active" : ""} onClick={() => setActiveView("applications")}>
          Applications
        </button>
      </nav>

      {error ? <p className="error-text">{error}</p> : null}

      {activeView === "jobs" ? (
        <main className="dashboard-grid">
          <aside className="filters-card">
            <div className="section-heading">
              <h2>Filters</h2>
              <button onClick={() => setFilters(defaultFilters)}>Clear all</button>
            </div>
            <label>
              Role / Title
              <input value={filters.role} onChange={(event) => setFilters((current) => ({ ...current, role: event.target.value }))} />
            </label>
            <label>
              Location
              <input value={filters.location} onChange={(event) => setFilters((current) => ({ ...current, location: event.target.value }))} />
            </label>
            <label>
              Date Posted
              <select value={filters.datePosted} onChange={(event) => setFilters((current) => ({ ...current, datePosted: event.target.value }))}>
                <option>Last 24 hours</option>
                <option>Last week</option>
                <option>Last month</option>
                <option>Any time</option>
              </select>
            </label>
            <label>
              Job Type
              <select value={filters.jobType} onChange={(event) => setFilters((current) => ({ ...current, jobType: event.target.value }))}>
                <option>Any</option>
                <option>Full-time</option>
                <option>Part-time</option>
                <option>Contract</option>
                <option>Internship</option>
              </select>
            </label>
            <label>
              Work Mode
              <select value={filters.workMode} onChange={(event) => setFilters((current) => ({ ...current, workMode: event.target.value }))}>
                <option>Any</option>
                <option>Remote</option>
                <option>Hybrid</option>
                <option>On-site</option>
              </select>
            </label>
            <label>
              Match Score
              <select value={filters.matchScore} onChange={(event) => setFilters((current) => ({ ...current, matchScore: event.target.value }))}>
                <option>All</option>
                <option>High</option>
                <option>Medium</option>
              </select>
            </label>
            <div>
              <span className="input-label">Skills</span>
              <div className="chip-wrap">
                {skillOptions.map((skill) => {
                  const active = filters.skills.includes(skill);
                  return (
                    <button
                      key={skill}
                      type="button"
                      className={active ? "chip active" : "chip"}
                      onClick={() =>
                        setFilters((current) => ({
                          ...current,
                          skills: active ? current.skills.filter((item) => item !== skill) : [...current.skills, skill]
                        }))
                      }
                    >
                      {skill}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="insight-card">
              <span className="small-label">Top matching themes</span>
              <div className="chip-wrap">
                {topSkills.length ? topSkills.map((skill) => <span key={skill} className="chip static">{skill}</span>) : <p>No skill insights yet.</p>}
              </div>
            </div>
          </aside>

          <section className="content-column">
            <section className="best-match-strip">
              <div className="section-heading">
                <h2>Best Matches</h2>
                <span>{bestMatches.length} ranked roles</span>
              </div>
              <div className="best-match-grid">
                {bestMatches.map((job) => (
                  <article key={job.id} className="mini-card">
                    <div className="mini-topline">
                      <strong>{job.title}</strong>
                      <span className={badgeTone(job.matchScore)}>{job.matchScore}%</span>
                    </div>
                    <p>{job.company}</p>
                    <small>{job.location} - {job.workMode}</small>
                  </article>
                ))}
              </div>
            </section>

            <section className="feed">
              <div className="section-heading">
                <h2>Job Feed</h2>
                <span>{jobs.length} results</span>
              </div>
              {loading ? <p>Loading jobs...</p> : null}
              {jobs.map((job) => (
                <article key={job.id} className="job-card">
                  <div className="job-card-top">
                    <div>
                      <h3>{job.title}</h3>
                      <p className="meta">{job.company} - {job.location} - {job.type}</p>
                    </div>
                    <span className={badgeTone(job.matchScore)}>{job.matchScore}% match</span>
                  </div>
                  <p>{job.description}</p>
                  <div className="chip-wrap">
                    <span className="chip static">{job.workMode}</span>
                    {job.skills.map((skill) => <span key={skill} className="chip static">{skill}</span>)}
                  </div>
                  <div className="explanation">
                    <strong>Why it matches</strong>
                    <p>Skills: {job.matchExplanation.matchingSkills.join(", ") || "No direct skill match detected"}</p>
                    <p>Experience: {job.matchExplanation.relevantExperience}</p>
                    <p>Keywords: {job.matchExplanation.keywordsAlignment}</p>
                  </div>
                  <div className="job-card-footer">
                    <small>Posted {formatDate(job.postedAt)}</small>
                    <button onClick={() => launchApply(job)}>Apply</button>
                  </div>
                </article>
              ))}
            </section>
          </section>
        </main>
      ) : (
        <section className="applications-board">
          <div className="section-heading">
            <h2>Applications Dashboard</h2>
            <span>{applications.length} tracked roles</span>
          </div>
          {applications.map((item) => (
            <article key={item.id} className="application-card">
              <div>
                <h3>{item.jobTitle}</h3>
                <p className="meta">{item.company} - {item.location}</p>
              </div>
              <select value={item.status} onChange={(event) => updateStatus(item.id, event.target.value)}>
                {statusOptions.map((status) => <option key={status}>{status}</option>)}
              </select>
              <div className="timeline">
                {item.timeline.map((step, index) => (
                  <div key={`${step.timestamp}-${index}`} className="timeline-item">
                    <strong>{step.status}</strong>
                    <span>{formatDate(step.timestamp)}</span>
                  </div>
                ))}
              </div>
            </article>
          ))}
          {!applications.length ? <p>No tracked applications yet.</p> : null}
        </section>
      )}

      <aside className={assistantOpen ? "assistant open" : "assistant"}>
        <button className="assistant-toggle" onClick={() => setAssistantOpen((current) => !current)}>
          {assistantOpen ? "Hide AI" : "Ask AI"}
        </button>
        {assistantOpen ? (
          <>
            <div className="assistant-header">
              <h2>Career Copilot</h2>
              <p>Updates filters directly from chat.</p>
            </div>
            <div className="assistant-messages">
              {assistantMessages.map((item, index) => (
                <div key={index} className={item.role === "assistant" ? "bubble assistant-bubble" : "bubble user-bubble"}>
                  {item.content}
                </div>
              ))}
            </div>
            <form className="assistant-form" onSubmit={handleAssistantSubmit}>
              <input placeholder="Show only remote jobs with React" value={assistantInput} onChange={(event) => setAssistantInput(event.target.value)} />
              <button type="submit">Send</button>
            </form>
          </>
        ) : null}
      </aside>

      {pendingJob ? (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h2>Did you apply to {pendingJob.title} at {pendingJob.company}?</h2>
            <div className="modal-actions">
              <button onClick={() => confirmApplication("Yes, Applied")}>Yes, Applied</button>
              <button onClick={() => confirmApplication("No, just browsing")}>No, just browsing</button>
              <button onClick={() => confirmApplication("Applied Earlier")}>Applied Earlier</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
