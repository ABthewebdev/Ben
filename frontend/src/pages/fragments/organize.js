import { organizeResponse } from "../../lib/fragments.mjs";

export const prerender = false;

export function POST({ request }) {
  return organizeResponse(request);
}
