# AI-Powered Job Tracker with Smart Matching

React + Fastify application that fetches jobs, scores them against a user resume, tracks applications with a return-to-app popup flow, and includes a LangGraph assistant that can directly update UI filters.

## Stack

- Frontend: React + Vite
- Backend: Node.js + Fastify
- AI matching: LangChain
- AI assistant orchestration: LangGraph
- Storage: JSON file in `backend/storage/db.json`
- Resume formats: PDF and TXT

## Demo Credentials

- Email: `test@gmail.com`
- Password: `test@123`

## Architecture Diagram

```text
+---------------+      HTTP       +----------------------+
| React Client  | -------------> | Fastify API          |
| - Login       |                | - Auth               |
| - Job feed    | <------------- | - Resume upload      |
| - Filters     |                | - Job feed           |
| - Apply popup |                | - Applications       |
| - AI sidebar  |                | - Assistant endpoint |
+-------+-------+                +----------+-----------+
        |                                   |
        | filter updates / chat             |
        v                                   v
+---------------+                +----------------------+
| LangGraph     |                | LangChain Matching   |
| - intent      |                | - resume/job scoring |
| - routing     |                | - explanation output |
| - state       |                +----------+-----------+
+---------------+                           |
                                            v
                                   +----------------------+
                                   | Job provider layer   |
                                   | - sample seed data   |
                                   | - external API hook  |
                                   +----------------------+
```

## Folder Structure

```text
backend/
  src/
    data/sampleJobs.js
    services/
      assistantGraph.js
      jobProvider.js
      matchingService.js
      resumeService.js
      store.js
    server.js
frontend/
  src/
    App.jsx
    api.js
    styles.css
```

## Setup Instructions

### Prerequisites

- Node.js 20+
- npm 10+

### Environment Variables

Copy `.env.example` to `.env` and fill in values as needed.

- `OPENAI_API_KEY`: optional but recommended. If omitted, the app falls back to heuristic scoring and heuristic intent parsing.
- `JOB_API_APP_ID` and `JOB_API_APP_KEY`: reserved for plugging in a live provider like Adzuna.
- `JOB_API_COUNTRY`: Adzuna country code, default `in`
- `PORT`: backend port, defaults to `3001`
- `VITE_API_BASE_URL`: frontend API base URL

### Local Run

```bash
npm install
npm run dev
```

Frontend runs on `http://localhost:5173` and backend runs on `http://localhost:3001`.

## LangChain & LangGraph Usage

### LangChain

- File: `backend/src/services/matchingService.js`
- LangChain is used to score each job against the uploaded resume.
- The prompt requests:
  - numeric score
  - matching skills
  - relevant experience
  - keyword alignment
- If no API key is present or the model call fails, the service falls back to a deterministic heuristic scorer.

### LangGraph

- File: `backend/src/services/assistantGraph.js`
- The graph handles:
  - intent detection
  - action routing with conditional edges
  - request-level conversation state
  - validated filter output for direct frontend updates
- The frontend applies the returned filter object to the actual filter state, so AI changes the UI instead of only replying in text.

## AI Matching Logic

- Resume text is extracted once at upload time and stored in JSON.
- Every job is scored when the feed is requested.
- Each card shows:
  - score from `0` to `100`
  - color-coded badge
  - explanation for skills, experience, and keyword overlap
- The top `6-8` roles are shown in the Best Matches section.

### Why it works

- Skill overlap captures explicit fit.
- Title overlap adds lightweight experience alignment.
- Keyword alignment gives a useful fallback when exact skills are sparse.

### Performance Considerations

- Parsing is one-time per upload.
- Matching can be moved to background precomputation for larger feeds.
- The current structure supports adding caching without changing the frontend contract.

## Popup Flow Design

When a user clicks `Apply`, the external job page opens immediately in a new tab. The app then prompts for confirmation when the user comes back.

### Why this design

- It stays close to the actual application moment.
- It avoids blocking the user before they leave the site.
- It captures ambiguity with `No, just browsing` and `Applied Earlier`.

### Edge Cases Handled

- Browsing without applying does not create an application record.
- Reconfirming an already tracked role appends to the timeline instead of duplicating it.
- Replacing a resume updates the existing user profile instead of creating another one.

### Alternative Approaches Considered

- Auto-mark on click was rejected because it overstates intent.
- Follow-up email confirmation was rejected because it adds too much friction for this product shape.

## AI Assistant UI Choice

The app uses a floating, collapsible assistant panel.

### UX Reasoning

- It keeps the assistant visible without taking permanent layout space.
- It works well on mobile because it can collapse when not needed.
- It creates a direct relationship between chat requests and visible filter changes.

## Scalability

### 100+ jobs

- Batch or cache match scoring
- Paginate provider results
- Precompute skill vectors per job

### 10,000 users

- Replace JSON with Postgres
- Add background workers for parsing and scoring
- Persist job syncs in a dedicated data store
- Add durable auth/session management

## Tradeoffs

- The repository uses seeded jobs with a provider hook point rather than a live external API by default.
- The assistant keeps request-level state instead of durable conversation memory.
- Authentication is intentionally simple because the assignment specifies a single demo account.

## Deployment Notes

- Frontend: Vercel or Netlify
- Backend: Render, Railway, or Fly.io
- Set `VITE_API_BASE_URL` to the deployed backend `/api` URL

## Deliverables Checklist

- Live-ready React frontend: yes
- Fastify backend: yes
- LangChain matching: yes
- LangGraph assistant: yes
- AI-controlled filters: yes
- Match scores + best matches: yes
- Resume upload and replacement: yes
- Smart application tracking: yes
- `.env.example`: yes
