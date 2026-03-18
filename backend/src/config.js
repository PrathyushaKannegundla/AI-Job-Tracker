import dotenv from "dotenv";

dotenv.config();

export const config = {
  port: Number(process.env.PORT || 3001),
  openAIApiKey: process.env.OPENAI_API_KEY || "",
  jobApiAppId: process.env.JOB_API_APP_ID || "",
  jobApiAppKey: process.env.JOB_API_APP_KEY || "",
  jobApiCountry: process.env.JOB_API_COUNTRY || "in"
};
