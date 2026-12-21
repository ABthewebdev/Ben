import { signupResponse } from "../../lib/fragments.mjs";

export const prerender = false;

export function POST({ request }) {
  return signupResponse(request);
}
