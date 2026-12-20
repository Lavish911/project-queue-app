# Project Queue

## How to run it

You’ll need Node.js 24 or later. Run these commands in the project folder.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) and click **Run assignment** twice. With the sample data, the first click assigns [6 of the 9 requests](queue.png). The second says “Assigned 0 requests.” Those six keep their agents. The queue shows why the other three are still waiting.

Run `npm test` for the tests. For production, run `npm run build` and then `npm start`.

## API

- `GET /api/queue` lists agents, requests, assignments and reasons for unassigned requests.
- `POST /api/requests` takes `title`, `priority`, `skill` and `effortPoints`. The server sets the ID and creation time.
- `POST /api/assign` takes no input and returns `assignedCount` and `unassignedIds`.

## Design Notes

On the first run, the app copies the agents and requests from `seed.json` into separate SQLite tables in `queue.db`. Your requests and assignments are still there after a restart.

The app subtracts the points each agent has already used. It then checks unassigned requests by priority, starting with 1. Ties go to the oldest request, then the lowest request ID.

Each agent needs the right skill and enough points. Whoever would have the most points left gets the request. If two agents tie, the lower agent ID wins.

The app trims spaces around titles. Effort is always a whole number. Filters only change what you see.

With more time, I’d add a test to check that assignments survive a server restart.

## Time and status

The initial build and checks took about 15 minutes. All requested features are complete. I used generative AI for the code, tests and README, so this version doesn’t meet the assessment’s no-AI rule.
