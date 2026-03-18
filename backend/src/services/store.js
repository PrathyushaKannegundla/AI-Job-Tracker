import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const storageDir = path.resolve(__dirname, "../../storage");
const dbPath = path.join(storageDir, "db.json");
const templatePath = path.join(storageDir, "db.template.json");

async function ensureDb() {
  await fs.mkdir(storageDir, { recursive: true });
  try {
    await fs.access(dbPath);
  } catch {
    await fs.writeFile(dbPath, await fs.readFile(templatePath, "utf8"), "utf8");
  }
}

export async function readDb() {
  await ensureDb();
  return JSON.parse(await fs.readFile(dbPath, "utf8"));
}

export async function writeDb(data) {
  await ensureDb();
  await fs.writeFile(dbPath, JSON.stringify(data, null, 2), "utf8");
  return data;
}

export async function updateDb(mutator) {
  const current = await readDb();
  const next = await mutator(current);
  await writeDb(next);
  return next;
}
