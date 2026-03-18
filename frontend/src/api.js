const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3001/api";

async function request(path, { method = "GET", body, token } = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || "Request failed");
  }

  return response.json();
}

export const api = {
  login: (body) => request("/auth/login", { method: "POST", body }),
  getProfile: (token) => request("/profile", { token }),
  uploadResume: (token, body) => request("/profile/resume", { method: "POST", token, body }),
  getJobs: (token, filters) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (Array.isArray(value) && value.length) {
        params.set(key, value.join(","));
      } else if (typeof value === "string" && value) {
        params.set(key, value);
      } else if (["datePosted", "jobType", "workMode", "matchScore"].includes(key)) {
        params.set(key, value);
      }
    });
    return request(`/jobs?${params.toString()}`, { token });
  },
  getApplications: (token) => request("/applications", { token }),
  confirmApplication: (token, body) => request("/applications/confirm", { method: "POST", token, body }),
  updateApplicationStatus: (token, id, body) => request(`/applications/${id}/status`, { method: "PATCH", token, body }),
  assistantMessage: (token, body) => request("/assistant/message", { method: "POST", token, body })
};
