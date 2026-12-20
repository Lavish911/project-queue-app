"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Queue } from "../queue";

const priorities = ["1 - High", "2 - Medium", "3 - Low"];
const reasons: Record<string, string> = {
  no_matching_skill: "No matching skill",
  no_capacity: "Not enough capacity"
};

export default function Page() {
  const [queue, setQueue] = useState<Queue>({ agents: [], requests: [] });
  const [priority, setPriority] = useState("");
  const [assignment, setAssignment] = useState("");
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("Loading requests...");

  async function loadQueue(message = "") {
    try {
      const response = await fetch("/api/queue");
      if (!response.ok) throw new Error();
      const data: Queue = await response.json();
      setQueue(data);
      setMessage(message);
      return data;
    } catch {
      setMessage("Could not load the queue. Refresh the page to try again.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    loadQueue();
  }, []);

  async function addRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const item = {
      title: fields.get("title"),
      priority: Number(fields.get("priority")),
      skill: fields.get("skill"),
      effortPoints: Number(fields.get("effortPoints"))
    };

    setBusy(true);
    setMessage("Adding request...");
    try {
      const response = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item)
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error);
        setBusy(false);
        return;
      }

      form.reset();
      setPriority("");
      setAssignment("");
      await loadQueue(`Request ${result.id} added.`);
    } catch {
      setMessage("Could not add the request.");
      setBusy(false);
    }
  }

  async function runAssignment() {
    setBusy(true);
    setMessage("Running assignment...");
    try {
      const response = await fetch("/api/assign", { method: "POST" });
      if (!response.ok) throw new Error();
      const { assignedCount } = await response.json();
      const data = await loadQueue();
      if (!data) return;

      let text = `Assigned ${assignedCount} ${assignedCount === 1 ? "request" : "requests"}.`;
      for (const [reason, label] of Object.entries(reasons)) {
        const ids = data.requests.filter(r => r.reason === reason).map(r => r.id);
        if (ids.length) text += ` ${label} for ${ids.join(", ")}.`;
      }
      setMessage(text);
    } catch {
      setMessage("Could not run assignment.");
      setBusy(false);
    }
  }

  const rows = queue.requests.filter(item => {
    if (priority && item.priority !== Number(priority)) return false;
    if (assignment === "assigned" && !item.agentId) return false;
    if (assignment === "unassigned" && item.agentId) return false;
    return true;
  });

  return (
    <main>
      <h1>Project Queue</h1>

      <form onSubmit={addRequest}>
        <label className="title">Title
          <input name="title" required minLength={3} />
        </label>
        <label>Priority
          <select name="priority">
            {priorities.map((label, i) => <option key={label} value={i + 1}>{label}</option>)}
          </select>
        </label>
        <label>Skill
          <select name="skill">
            <option value="api">API</option>
            <option value="ui">UI</option>
            <option value="data">Data</option>
            <option value="security">Security</option>
          </select>
        </label>
        <label>Effort (1–5)
          <input name="effortPoints" type="number" min="1" max="5" required />
        </label>
        <button disabled={busy}>Add request</button>
      </form>

      <div className="filters">
        <label>Priority
          <select value={priority} onChange={e => setPriority(e.target.value)}>
            <option value="">All priorities</option>
            {priorities.map((label, i) => <option key={label} value={i + 1}>{label}</option>)}
          </select>
        </label>
        <label>Assignment
          <select value={assignment} onChange={e => setAssignment(e.target.value)}>
            <option value="">All requests</option>
            <option value="assigned">Assigned</option>
            <option value="unassigned">Unassigned</option>
          </select>
        </label>
        <button disabled={busy} onClick={runAssignment}>Run assignment</button>
      </div>

      <p role="status">{message}</p>

      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Request</th>
            <th>Priority</th>
            <th>Skill</th>
            <th>Effort</th>
            <th>Agent or reason</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(item => {
            const agent = queue.agents.find(a => a.id === item.agentId);
            const status = item.reason ? reasons[item.reason] : "Awaiting assignment";

            return (
              <tr key={item.id}>
                <td>{item.id}</td>
                <td>{item.title}</td>
                <td>{priorities[item.priority - 1]}</td>
                <td data-label="Skill">{item.skill}</td>
                <td data-label="Effort">{item.effortPoints}</td>
                <td data-label={agent ? "Agent" : "Status"}>{agent?.name || status}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!busy && queue.requests.length > 0 && !rows.length && <p>No matching requests.</p>}
    </main>
  );
}
