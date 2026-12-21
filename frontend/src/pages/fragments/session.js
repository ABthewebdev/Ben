import { sessionResponse } from "../../lib/fragments.mjs";

export const prerender = false;

export function GET({ request }) {
  return sessionResponse(request);
}
