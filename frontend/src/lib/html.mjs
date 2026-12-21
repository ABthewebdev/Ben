export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function formatError(data) {
  if (!data || typeof data !== "object") return "Something went wrong.";
  if (typeof data.detail === "string") return data.detail;
  for (const [key, value] of Object.entries(data)) {
    if (key === "code" || key === "detail") continue;
    const messages = Array.isArray(value) ? value : [value];
    for (const message of messages) {
      if (typeof message === "string") return message;
    }
  }
  return "Something went wrong.";
}
