import { DatabaseSync } from "node:sqlite";
import seed from "./seed.json" with { type: "json" };

type Agent = typeof seed.agents[number];
type Ticket = typeof seed.requests[number] & {
  agentId: string | null;
  reason: string | null;
};

let db: DatabaseSync;

export function getDb() {
  if (db?.isOpen) return db;

  db = new DatabaseSync(process.env.QUEUE_DB || "queue.db", { timeout: 5000 });
  try {
    db.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS agents (
        id TEXT PRIMARY KEY, name TEXT, skills TEXT, capacityPoints INTEGER
      );
      CREATE TABLE IF NOT EXISTS requests (
        id TEXT PRIMARY KEY, title TEXT, priority INTEGER, createdAt TEXT,
        skill TEXT, effortPoints INTEGER, agentId TEXT REFERENCES agents(id), reason TEXT
      );
    `);

    if (!db.prepare("SELECT id FROM agents LIMIT 1").get()) {
      const addAgent = db.prepare("INSERT INTO agents VALUES (?, ?, ?, ?)");
      for (const agent of seed.agents) {
        addAgent.run(agent.id, agent.name, JSON.stringify(agent.skills), agent.capacityPoints);
      }

      const addRequest = db.prepare("INSERT INTO requests VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)");
      for (const item of seed.requests) {
        addRequest.run(item.id, item.title, item.priority, item.createdAt, item.skill, item.effortPoints);
      }
    }
    db.exec("COMMIT");
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export function getQueue() {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM agents ORDER BY id").all();
  const agents: Agent[] = rows.map(row => ({
    id: String(row.id),
    name: String(row.name),
    skills: JSON.parse(String(row.skills)),
    capacityPoints: Number(row.capacityPoints)
  }));

  const requests = db.prepare(`
    SELECT * FROM requests ORDER BY priority, julianday(createdAt), id
  `).all() as Ticket[];
  return { agents, requests };
}

export type Queue = ReturnType<typeof getQueue>;

export function assign() {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const { agents, requests } = getQueue();
    for (const item of requests) {
      if (item.agentId) {
        const agent = agents.find(a => a.id === item.agentId);
        if (agent) agent.capacityPoints -= item.effortPoints;
      }
    }

    const update = db.prepare("UPDATE requests SET agentId = ?, reason = ? WHERE id = ?");
    const unassignedIds: string[] = [];
    let assignedCount = 0;

    for (const item of requests) {
      if (item.agentId) continue;

      let best: Agent | undefined;
      let reason = "no_matching_skill";
      for (const agent of agents) {
        if (!agent.skills.includes(item.skill)) continue;
        reason = "no_capacity";
        if (agent.capacityPoints < item.effortPoints) continue;
        if (!best || agent.capacityPoints > best.capacityPoints) {
          best = agent;
        }
      }

      if (best) {
        best.capacityPoints -= item.effortPoints;
        update.run(best.id, null, item.id);
        assignedCount++;
      } else {
        if (item.reason !== reason) update.run(null, reason, item.id);
        unassignedIds.push(item.id);
      }
    }
    db.exec("COMMIT");
    return { assignedCount, unassignedIds };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
