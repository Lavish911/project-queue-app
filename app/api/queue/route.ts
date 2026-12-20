import { getQueue } from "../../../queue.ts";

export function GET() {
  return Response.json(getQueue());
}
