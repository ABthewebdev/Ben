import { acceptResponse } from "../../lib/fragments.mjs";

export const prerender = false;

export function POST({ request }) {
  return acceptResponse(request);
}
