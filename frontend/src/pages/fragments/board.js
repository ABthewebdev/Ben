import { boardResponse } from "../../lib/fragments.mjs";

export const prerender = false;

export function POST({ request }) {
  return boardResponse(request);
}
