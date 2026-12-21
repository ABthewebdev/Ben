import { notesResponse } from "../../lib/fragments.mjs";

export const prerender = false;

export function GET({ request }) {
  return notesResponse(request);
}
