import { convertUrl } from "@/lib/convert";
import { normalizeUrl } from "@/lib/url";

export async function POST(request: Request) {
  let input: unknown;
  try {
    input = ((await request.json()) as { url?: unknown }).url;
  } catch {
    input = null;
  }
  const url = typeof input === "string" ? normalizeUrl(input) : null;
  if (!url) return Response.json({ reason: "fetch_failed" }, { status: 400 });

  const result = await convertUrl(url);
  return result.ok
    ? Response.json({ doc: result.doc })
    : Response.json({ reason: result.reason }, { status: 422 });
}
