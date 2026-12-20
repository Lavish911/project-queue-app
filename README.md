# Project Queue

Use Node.js 24 or later. Run these commands in the project folder.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Run `npm test` for the tests. For production, run `npm run build` and then `npm start`.

## API

- `GET /api/queue` returns agents and requests, including each request's agent ID and reason.
- `POST /api/requests` accepts JSON with `title`, `priority`, `skill` and `effortPoints`. The server sets the ID and creation time.
- `POST /api/assign` takes no input and returns `assignedCount` and `unassignedIds`.

## Design Notes

On first use, the app loads `seed.json` into the agents and requests tables in `queue.db`. A new request has no agent or reason until assignment runs.

Each run deducts assigned effort from each agent's capacity. It processes unassigned requests by priority, creation time and ID in ascending order. Among agents with the skill and enough capacity, it picks the one with the most points left after assignment. The lowest agent ID breaks a tie. SQLite saves the run in one transaction.

Titles are trimmed before counting characters. Effort uses whole points. Filters only affect the table.

With more time, I would include the server restart check in `npm test`.

The AI-assisted implementation and checks took about 15 minutes. All requested app features are complete. This reference does not meet the assessment's no-AI rule.
