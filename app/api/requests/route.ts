import { getDb } from "../../../queue.ts";

function invalid(error: string) {
  return Response.json({ error }, { status: 400 });
}

export async function POST(request: Request) {
  const data = await request.json().catch(() => null);
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return invalid("Send a JSON object with the request details.");
  }

  const { priority, skill, effortPoints } = data;
  const title = typeof data.title === "string" ? data.title.trim() : "";
  const length = Array.from(title).length;
  if (length < 3 || length > 120) {
    return invalid("Title must be 3 to 120 characters long.");
  }
  if (![1, 2, 3].includes(priority)) {
    return invalid("Priority must be 1, 2 or 3.");
  }
  if (!["api", "ui", "data", "security"].includes(skill)) {
    return invalid("Skill must be api, ui, data or security.");
  }
  if (!Number.isInteger(effortPoints) || effortPoints < 1 || effortPoints > 5) {
    return invalid("Effort must be a whole number from 1 to 5.");
  }

  const item = getDb().prepare(`
    INSERT INTO requests (id, title, priority, createdAt, skill, effortPoints)
    SELECT 'R' || (MAX(CAST(substr(id, 2) AS INTEGER)) + 1), ?, ?, ?, ?, ?
    FROM requests RETURNING *
  `).get(title, priority, new Date().toISOString(), skill, effortPoints);

  return Response.json(item, { status: 201 });
}
