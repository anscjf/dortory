import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { googleRoute, verifyGoogleIdentity } from "../lib/google.mjs";

const LEGACY_SOURCE = "https://finder-seocheon-housing.boldchord514.chatgpt.site";
const SITE_SOURCE = "https://dortory-seocheon.moonfe12.chatgpt.site";
const PORTAL_ORIGIN = "https://dortory-seocheon.vercel.app";
const API_PATHS = new Set(["/api/admin/session", "/api/admin/logs", "/api/admin/mail", "/api/workspace", "/api/user/cases", "/api/catalog", "/api/workplaces", "/api/catalog/research", "/api/rag/status", "/api/rag/query", "/api/chat/status", "/api/chat"]);
const USER_COOKIE = "__Host-dortory_portal";
const ADMIN_COOKIE = "__Host-dortory_admin";
const SITE_FLOW_COOKIE = "__Host-dortory_site_login";
const SITE_FLOW_SECONDS = 600;

function cookieValue(header, name) {
  const match = header?.split(";").map((part) => part.trim()).find((part) => part.startsWith(name + "="));
  return match?.slice(name.length + 1) ?? "";
}

function cookie(name, value, seconds, sameSite = "Lax") {
  return `${name}=${value}; Max-Age=${seconds}; Path=/; HttpOnly; Secure; SameSite=${sameSite}`;
}

function reply(status, body, cookies = []) {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  for (const line of cookies) headers.append("Set-Cookie", line);
  return new Response(JSON.stringify(body), { status, headers });
}

function redirect(location, cookies = []) {
  const headers = new Headers({ Location: location, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" });
  for (const line of cookies) headers.append("Set-Cookie", line);
  return new Response(null, { status: 303, headers });
}

function sign(secret, content) {
  return createHmac("sha256", secret).update(content).digest("base64url");
}

function safeNext(value) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.length > 1000) return "/#/dashboard";
  const parsed = new URL(value, "https://dortory.invalid");
  return parsed.origin === "https://dortory.invalid" ? parsed.pathname + parsed.search + parsed.hash : "/#/dashboard";
}

function canonicalOrigin(environment) {
  const value = environment.DORTORY_PUBLIC_ORIGIN || (environment.DORTORY_VERCEL_BRIDGE_KEY ? PORTAL_ORIGIN : "https://" + environment.VERCEL_URL);
  const url = new URL(value);
  if (url.origin !== value || url.protocol !== "https:" || !/^[a-z\d-]+\.vercel\.app$/.test(url.hostname)) throw new Error("Invalid deployed origin");
  return value;
}

function sitesOrigin(environment) {
  const source = environment.DORTORY_SITE_BACKEND || (environment.DORTORY_VERCEL_BRIDGE_KEY ? SITE_SOURCE : LEGACY_SOURCE);
  const url = new URL(source);
  if (url.origin !== source || url.protocol !== "https:" || !url.hostname.endsWith(".chatgpt.site")) throw new Error("Invalid Sites origin");
  return source;
}

function bridgeSecret(environment) {
  return environment.DORTORY_VERCEL_BRIDGE_KEY || environment.DORTORY_VERCEL_SECRET;
}

async function relay(environment, origin, fields, upstream = fetch) {
  const packet = JSON.stringify({ version: 1, timestamp: Date.now(), origin, ...fields });
  const analysis = fields.path?.split("?")[0] === "/api/workspace" && fields.method === "POST" && fields.body?.action === "analyze-case";
  const response = await upstream(sitesOrigin(environment) + "/api/vercel/relay", {
    method: "POST", redirect: "manual",
    headers: {
      "Content-Type": "application/json",
      ...(environment.DORTORY_ORIGIN_ACCESS && { "OAI-Sites-Authorization": "Bearer " + environment.DORTORY_ORIGIN_ACCESS }),
      "X-Dortory-Signature": sign(bridgeSecret(environment), packet),
    },
    body: packet, signal: AbortSignal.timeout(analysis ? 40000 : fields.path === "/api/chat" ? 35000 : 18000),
  });
  const type = response.headers.get("Content-Type") || "";
  if (!type.includes("application/json")) throw new Error("Unexpected origin response");
  return response;
}

function sameSignature(first, second) {
  if (typeof first !== "string" || typeof second !== "string" || first.length !== second.length) return false;
  const a = Buffer.from(first);
  const b = Buffer.from(second);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function siteLoginRoute(request, incoming, route, env, origin, upstream) {
  if (route !== "/signin-with-chatgpt" && route !== "/auth/site/callback") return null;
  if (request.method !== "GET") return reply(405, { error: "지원하지 않는 요청입니다." });
  const clearFlow = cookie(SITE_FLOW_COOKIE, "", 0);
  if (route === "/signin-with-chatgpt") {
    if (incoming.origin !== origin) {
      const next = encodeURIComponent(safeNext(incoming.searchParams.get("return_to")));
      return redirect(origin + "/signin-with-chatgpt?return_to=" + next);
    }
    const state = randomBytes(32).toString("base64url");
    const payload = Buffer.from(JSON.stringify({
      at: Date.now(), state, next: safeNext(incoming.searchParams.get("return_to")),
    })).toString("base64url");
    const signedFlow = payload + "." + sign(bridgeSecret(env), payload);
    return redirect(sitesOrigin(env) + "/auth/vercel/authorize?state=" + state, [cookie(SITE_FLOW_COOKIE, signedFlow, SITE_FLOW_SECONDS)]);
  }
  const value = cookieValue(request.headers.get("Cookie"), SITE_FLOW_COOKIE);
  const [payload, signature, extra] = value.length <= 3000 ? value.split(".") : [];
  const code = incoming.searchParams.get("code");
  const state = incoming.searchParams.get("state");
  try {
    if (incoming.origin !== origin || !payload || extra !== undefined || !sameSignature(signature, sign(bridgeSecret(env), payload))
      || !/^[a-f\d]{64}$/.test(code ?? "") || !/^[\w-]{43}$/.test(state ?? "")) throw new Error("Invalid login state");
    const flow = JSON.parse(Buffer.from(payload, "base64url").toString());
    const age = Date.now() - flow.at;
    if (!Number.isSafeInteger(flow.at) || age < 0 || age > SITE_FLOW_SECONDS * 1000 || !sameSignature(flow.state, state)) {
      throw new Error("Invalid login state");
    }
    const response = await relay(env, origin, { action: "site-session", code, state }, upstream);
    const grant = await response.json();
    if (!response.ok || !/^[a-f\d]{64}$/.test(grant.session ?? "") || !Number.isSafeInteger(grant.expires)
      || grant.expires <= Date.now()) throw new Error("Session unavailable");
    return redirect(safeNext(flow.next), [
      clearFlow,
      cookie(USER_COOKIE, grant.session, Math.floor((grant.expires - Date.now()) / 1000)),
      cookie(ADMIN_COOKIE, "", 0, "Strict"),
    ]);
  } catch {
    return reply(403, { error: "로그인 확인을 완료하지 못했습니다. 도토리에서 다시 로그인해 주세요." }, [clearFlow]);
  }
}

export async function handlePortal(request, environment = process.env, upstream = fetch, verifyIdentity = verifyGoogleIdentity) {
  const incoming = new URL(request.url);
  const route = incoming.searchParams.get("route") || incoming.pathname;
  if (route === "/api/housing/roadview-config" && request.method === "GET") {
    const key = environment.KAKAO_MAPS_JAVASCRIPT_KEY?.trim() || "";
    return reply(200, { appKey: /^[a-f\d]{32}$/i.test(key) ? key : "" });
  }
  const nativeLogin = Boolean(environment.DORTORY_VERCEL_BRIDGE_KEY);
  if (!bridgeSecret(environment) || (!nativeLogin && !environment.DORTORY_ORIGIN_ACCESS)) {
    return reply(503, { error: "도토리의 서버 연결 설정을 확인해 주세요." });
  }
  let origin;
  try { origin = canonicalOrigin(environment); } catch { return reply(503, { error: "도토리 배포 주소를 확인해 주세요." }); }
  if (nativeLogin) {
    const login = await siteLoginRoute(request, incoming, route, environment, origin, upstream);
    if (login) return login;
    if (route === "/api/admin/google" && request.method === "GET") return reply(200, { configured: false, canManage: false });
  } else {
    const google = await googleRoute({request, env: environment, upstream, verifyIdentity, origin, route, relay, cookieValue, cookie, reply, redirect, safeNext});
    if (google) return google;
  }
  const session = cookieValue(request.headers.get("Cookie"), USER_COOKIE);
  const adminSession = cookieValue(request.headers.get("Cookie"), ADMIN_COOKIE);
  if (route === "/auth/logout" || route === "/signout-with-chatgpt") {
    const nativeExit = nativeLogin && route === "/signout-with-chatgpt" && request.method === "GET"
      && incoming.origin === origin && request.headers.get("Sec-Fetch-Site") !== "cross-site";
    if (!nativeExit && (request.method !== "POST" || request.headers.get("Origin") !== origin)) return reply(405, { error: "지원하지 않는 요청입니다." });
    try { await relay(environment, origin, { action: "revoke", session, adminSession }, upstream); }
    catch { return reply(503, { error: "로그아웃을 완료하지 못했습니다. 다시 시도해 주세요." }); }
    const next = nativeExit ? safeNext(incoming.searchParams.get("return_to")) : "/#/dashboard";
    return redirect(next, [cookie(USER_COOKIE, "", 0), cookie(ADMIN_COOKIE, "", 0, "Strict"), cookie(SITE_FLOW_COOKIE, "", 0)]);
  }
  if (!API_PATHS.has(route) || !["GET", "POST", "PUT", "DELETE"].includes(request.method)) {
    return reply(404, { error: "요청한 기능을 찾을 수 없습니다." });
  }
  if (!["GET", "HEAD"].includes(request.method) && (request.headers.get("Origin") !== origin
    || request.headers.get("Content-Type")?.split(";")[0] !== "application/json")) {
    return reply(403, { error: "도토리 화면에서 다시 시도해 주세요." });
  }
  let body;
  if (request.method !== "GET") {
    const text = await request.text();
    if (text.length > 1100000) return reply(413, { error: "요청 분량을 확인해 주세요." });
    try { body = JSON.parse(text); } catch { return reply(400, { error: "입력 항목을 확인해 주세요." }); }
  }
  let path = route;
  if (route === "/api/workplaces" || route === "/api/catalog/research") {
    const search = new URLSearchParams();
    for (const key of ["q","region","kind","upper","limit","offset"]) if (incoming.searchParams.has(key)) search.set(key,incoming.searchParams.get(key));
    if (search.size) path += "?" + search;
  }
  if (route === "/api/workspace" && incoming.searchParams.get("refresh") === "1") path += "?refresh=1";
  if (route === "/api/admin/logs") {
    const search = new URLSearchParams();
    for (const key of ["before", "action", "outcome"]) if (incoming.searchParams.has(key)) search.set(key, incoming.searchParams.get(key));
    if (search.size) path += "?" + search;
  }
  try {
    const response = await relay(environment, origin, {
      action: "request", path, method: request.method, body, session,
      adminSession,
    }, upstream);
    const headers = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store" });
    if (route === "/api/admin/session" && response.ok) {
      if (request.method === "DELETE") headers.set("Set-Cookie", cookie(ADMIN_COOKIE, "", 0, "Strict"));
      else if (request.method === "POST") {
        const grant = response.headers.get("Set-Cookie")?.match(/(?:^|,\s*)__Host-dortory_admin=([a-f\d]{64})(?:;|,|$)/);
        if (!grant) return reply(503, { error: "관리자 세션을 연결하지 못했습니다. 다시 로그인해 주세요." });
        headers.set("Set-Cookie", cookie(ADMIN_COOKIE, grant[1], 8 * 60 * 60, "Strict"));
      }
    }
    return new Response(response.body, { status: response.status, headers });
  } catch {
    console.error(JSON.stringify({ service: "dortory", event: "origin_request", outcome: "failed", path: route }));
    return reply(503, { error: "도토리 자료 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요." });
  }
}

export default async function handler(req, res) {
  const origin = "https://" + (req.headers.host || process.env.VERCEL_URL || "invalid.vercel.app");
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) if (value != null) headers.set(key, Array.isArray(value) ? value.join(", ") : value);
  const options = { method: req.method, headers };
  if (!["GET", "HEAD"].includes(req.method)) {
    options.body = typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {});
  }
  const url = new URL(req.url, origin);
  if (typeof req.query?.route === "string") url.searchParams.set("route", req.query.route);
  const response = await handlePortal(new Request(url.href, options));
  res.statusCode = response.status;
  for (const [key, value] of response.headers) if (key.toLowerCase() !== "set-cookie") res.setHeader(key, value);
  const cookies = response.headers.getSetCookie();
  if (cookies.length) res.setHeader("Set-Cookie", cookies);
  res.end(Buffer.from(await response.arrayBuffer()));
}
