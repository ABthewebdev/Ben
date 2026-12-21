import { deleteNoteResponse, openNoteResponse } from "../../../lib/fragments.mjs";

export const prerender = false;

export function GET({ request, params }) {
  return openNoteResponse(request, params.id);
}

export function DELETE({ request, params }) {
  return deleteNoteResponse(request, params.id);
}
