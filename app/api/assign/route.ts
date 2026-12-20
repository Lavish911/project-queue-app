import { assign } from "../../../queue.ts";

export async function POST(request: Request) {
  const body = (await request.text()).trim();
  if (body && !/^\{\s*\}$/.test(body)) {
    return Response.json({ error: "Run assignment without any fields." }, { status: 400 });
  }
  return Response.json(assign());
}
