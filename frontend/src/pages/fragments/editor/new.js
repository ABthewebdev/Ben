import { newNoteResponse } from "../../../lib/fragments.mjs";

export const prerender = false;

export function GET({ request }) {
  return newNoteResponse(request);
}
