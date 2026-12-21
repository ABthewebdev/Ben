import { logoutResponse } from "../../lib/fragments.mjs";

export const prerender = false;

export function POST({ request }) {
  return logoutResponse(request);
}
