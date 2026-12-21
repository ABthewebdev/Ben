function apiOrigin() {
  const value = process.env.API_ORIGIN;
  if (!value) {
    const error = new Error("API_ORIGIN is not set");
    error.code = "API_ORIGIN";
    throw error;
  }
  return value.replace(/\/$/, "");
}

export function mergeCookies(cookieHeader, setCookies) {
  const jar = new Map();
  for (const part of (cookieHeader ?? "").split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    jar.set(trimmed.slice(0, eq), trimmed.slice(eq + 1));
  }
  for (const cookie of setCookies) {
    const pair = cookie.split(";")[0];
    const eq = pair.indexOf("=");
    if (eq === -1) continue;
    jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1));
  }
  return [...jar.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
}

function csrfFrom(cookieHeader) {
  const row = (cookieHeader ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("csrftoken="));
  return row ? decodeURIComponent(row.slice("csrftoken=".length)) : "";
}

export async function callDjango(cookieHeader, method, path, body) {
  const headers = new Headers();
  headers.set("accept", "application/json");
  if (cookieHeader) headers.set("cookie", cookieHeader);
  if (method !== "GET" && method !== "HEAD") {
    const token = csrfFrom(cookieHeader);
    if (token) headers.set("x-csrftoken", token);
    if (body !== undefined) headers.set("content-type", "application/json");
  }
  const response = await fetch(`${apiOrigin()}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
  const setCookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: "The server returned an unexpected response." };
    }
  }
  return {
    ok: response.status >= 200 && response.status < 300,
    status: response.status,
    data,
    setCookies,
  };
}

export function jar(initial = "") {
  let cookieHeader = initial ?? "";
  const setCookies = [];
  return {
    cookieHeader: () => cookieHeader,
    setCookies: () => setCookies,
    async call(method, path, body) {
      const result = await callDjango(cookieHeader, method, path, body);
      cookieHeader = mergeCookies(cookieHeader, result.setCookies);
      setCookies.push(...result.setCookies);
      return result;
    },
  };
}
