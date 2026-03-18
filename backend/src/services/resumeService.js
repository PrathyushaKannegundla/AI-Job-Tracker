import pdfParse from "pdf-parse";

export async function extractResumeText({ filename, mimeType, base64 }) {
  const buffer = Buffer.from(base64, "base64");
  if (mimeType === "text/plain" || filename.toLowerCase().endsWith(".txt")) {
    return buffer.toString("utf8");
  }

  if (mimeType === "application/pdf" || filename.toLowerCase().endsWith(".pdf")) {
    const pdf = await pdfParse(buffer);
    return pdf.text;
  }

  throw new Error("Unsupported resume format. Please upload a PDF or TXT file.");
}

export function extractKeywords(text) {
  const catalog = [
    "React",
    "Node.js",
    "JavaScript",
    "TypeScript",
    "Python",
    "PyTorch",
    "TensorFlow",
    "Fastify",
    "SQL",
    "MongoDB",
    "AWS",
    "Docker",
    "GraphQL",
    "REST APIs",
    "MLOps",
    "LLMs",
    "Next.js",
    "Django",
    "PostgreSQL",
    "Redis"
  ];

  const lower = text.toLowerCase();
  return catalog.filter((item) => lower.includes(item.toLowerCase()));
}

export function summarizeResume(text) {
  const normalized = text.replace(/\s+/g, " ").trim();
  return {
    text: normalized,
    skills: extractKeywords(normalized),
    preview: normalized.slice(0, 400)
  };
}
