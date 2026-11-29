const SITE_GOOGLE_COOKIE = "__Host-dortory_google_flow";
const SITE_GOOGLE_FLOW_SECONDS = 300;
const SITE_GOOGLE_SCOPE = "https://www.googleapis.com/auth/gmail.send";
const SITE_GOOGLE_CALLBACK = "/auth/google/callback";
const SITE_GOOGLE_CONFIG = "/api/admin/google";
const SITE_GOOGLE_SESSION = "site-google:";

async function googleSiteCipher(env, purpose) {
  const secret = new TextEncoder().encode(`dortory:google:${purpose}:${env.DORTORY_GOOGLE_KEY}`);
  return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", secret), "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function sealGoogleSiteData(env, purpose, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await googleSiteCipher(env, purpose),
    new TextEncoder().encode(JSON.stringify(data)));
  return bridgeBase64(iv) + "." + bridgeBase64(new Uint8Array(cipher));
}

async function openGoogleSiteData(env, purpose, value) {
  if (typeof value !== "string" || !/^[\w-]{16}\.[\w-]{22,3500}$/.test(value)) return null;
  try {
    const [iv, data] = value.split(".").map(bridgeDecode);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await googleSiteCipher(env, purpose), data);
    return JSON.parse(new TextDecoder().decode(plain));
  } catch { return null; }
}

async function googleSiteClient(env) {
  const row = await env.DB.prepare("SELECT contents FROM dortory_integrations WHERE id='google-oauth'").first();
  return openGoogleSiteData(env, "client", row?.contents);
}

function googleSiteEnabled(url, env) {
  return Boolean(env.DB && env.DORTORY_GOOGLE_KEY?.length >= 32 && env.DORTORY_SITE_ORIGIN === url.origin && url.protocol === "https:");
}

function googleSiteOwner(client, env) {
  const owner = client?.owner;
  return owner?.id && isPrimaryAdmin(owner, env) ? owner : null;
}

async function googleSiteRequest(request, env) {
  const url = new URL(request.url);
  const token = adminToken(request);
  if (!(url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/google/")) || !token
    || identity(request) || !googleSiteEnabled(url, env)) return request;

  const client = await googleSiteClient(env);
  const owner = googleSiteOwner(client, env);
  if (!owner) return request;
  const digest = await tokenDigest(token);
  const now = Date.now();
  const grant = await env.DB.prepare(`SELECT host.contents FROM dortory_host_sessions host
    JOIN dortory_admin_sessions admin ON admin.token_hash=? AND admin.user_id=? AND admin.expires_at>?
    WHERE host.session_key=? AND host.expires_at>?`).bind(digest, owner.id, now, SITE_GOOGLE_SESSION + digest, now).first();
  if (grant?.contents !== client.version) return request;

  const headers = new Headers(request.headers);
  headers.set("oai-authenticated-user-id", owner.id);
  headers.set("oai-authenticated-user-email", owner.email);
  return new Request(request, { headers });
}

function googleSiteFlowCookie(value, maxAge) {
  return `${SITE_GOOGLE_COOKIE}=${value}; Max-Age=${maxAge}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}

function googleSiteRedirect(location, ...cookies) {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

async function verifyGoogleSiteIdentity(token, audience, nonce) {
  if (typeof token !== "string" || token.length > 10000 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) throw new Error("Invalid ID token");
  const [head, body, signature] = token.split(".");
  const read = (value) => JSON.parse(new TextDecoder().decode(bridgeDecode(value)));
  const header = read(head);
  const claims = read(body);
  const now = Date.now() / 1000;
  if (header.alg !== "RS256" || typeof header.kid !== "string" || !["https://accounts.google.com", "accounts.google.com"].includes(claims.iss)
    || claims.aud !== audience || (claims.azp != null && claims.azp !== audience) || claims.nonce !== nonce
    || !Number.isSafeInteger(claims.exp) || claims.exp <= now || !Number.isSafeInteger(claims.iat)
    || claims.iat > now + 10 || claims.iat < now - 600 || claims.email_verified !== true
    || (claims.nbf != null && (!Number.isSafeInteger(claims.nbf) || claims.nbf > now + 10))
    || typeof claims.sub !== "string" || !/^[\w-]{1,255}$/.test(claims.sub) || typeof claims.email !== "string"
    || !normalizeEmail(claims.email)) throw new Error("Invalid Google identity claims");
  const jwks = await fetch("https://www.googleapis.com/oauth2/v3/certs", { redirect: "error", signal: AbortSignal.timeout(5000) });
  if (!jwks.ok) throw new Error("Google identity keys unavailable");
  const { keys } = await jwks.json();
  const jwk = keys.find((key) => key.kid === header.kid && key.kty === "RSA" && key.alg === "RS256" && key.use === "sig");
  if (!jwk) throw new Error("Google signing key unavailable");
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const key = await crypto.subtle.importKey("jwk", jwk, algorithm, false, ["verify"]);
  if (!await crypto.subtle.verify(algorithm.name, key, bridgeDecode(signature), new TextEncoder().encode(`${head}.${body}`))) {
    throw new Error("Google signature rejected");
  }
  return normalizeEmail(claims.email).toLowerCase();
}

async function updateGoogleSiteConfig(request, env, owner, enabled) {
  if (request.method === "GET") {
    const client = enabled ? await googleSiteClient(env) : null;
    const canManage = enabled && isPrimaryAdmin(owner, env) && await activeAdmin(request, env, owner);
    const sender = canManage ? await readGmail(env).catch(() => null) : null;
    return json({ enabled, canManage, configured: Boolean(googleSiteOwner(client, env)), connected: Boolean(sender), email: sender?.email ?? "" });
  }
  if (!["POST", "DELETE"].includes(request.method)) return json({ error: "지원하지 않는 요청입니다." }, 405);
  if (!enabled) return json({ error: "Google 연동 설정을 열 수 없습니다." }, 503);
  if (!sameOriginJson(request) || !isPrimaryAdmin(owner, env) || !await activeAdmin(request, env, owner)) return json({ error: "대표 관리자 계정으로 업무함을 열고 다시 시도해 주세요." }, 403);
  let statements;
  if (request.method === "DELETE") {
    statements = [env.DB.prepare("DELETE FROM dortory_integrations WHERE id IN ('google-oauth', 'gmail')"),
      auditStatement(env.DB, owner, "google.disconnect")];
  } else {
    const raw = await request.text();
    if (raw.length > 4096) return json({ error: "Google OAuth 설정을 확인해 주세요." }, 400);
    let payload;
    try { payload = JSON.parse(raw); } catch { return json({ error: "Google OAuth 설정을 확인해 주세요." }, 400); }
    const clientId = typeof payload?.clientId === "string" ? payload.clientId.trim() : "";
    const clientSecret = typeof payload?.clientSecret === "string" ? payload.clientSecret.trim() : "";
    if (!/^[\w-]{1,200}\.apps\.googleusercontent\.com$/.test(clientId) || !/^[\w-]{8,256}$/.test(clientSecret)) {
      return json({ error: "웹 애플리케이션의 클라이언트 ID와 보안 비밀번호를 입력해 주세요." }, 400);
    }
    const current = await googleSiteClient(env);
    if (current?.clientId === clientId && current.clientSecret === clientSecret && current.owner?.id === owner.id
      && current.owner.email === owner.email) {
      const sender = await readGmail(env).catch(() => null);
      return json({ enabled, configured: true, connected: Boolean(sender), email: sender?.email ?? "" });
    }
    const version = bridgeBase64(crypto.getRandomValues(new Uint8Array(16)));
    const contents = await sealGoogleSiteData(env, "client", { clientId, clientSecret, version, owner });
    statements = [env.DB.prepare("DELETE FROM dortory_integrations WHERE id='gmail'"),
      env.DB.prepare("INSERT INTO dortory_integrations (id, contents, updated_at) VALUES ('google-oauth', ?, ?) ON CONFLICT(id) DO UPDATE SET contents=excluded.contents, updated_at=excluded.updated_at")
        .bind(contents, Date.now()), auditStatement(env.DB, owner, "google.configure")];
  }
  await env.DB.batch(statements);
  return json({ enabled, configured: request.method === "POST", connected: false, email: "" });
}

async function googleSitesRoute(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (![SITE_GOOGLE_CONFIG, SITE_GOOGLE_CALLBACK, "/auth/google/start", "/auth/google/mail/start"].includes(path)) return null;
  const current = identity(request);
  const enabled = googleSiteEnabled(url, env);
  if (path === SITE_GOOGLE_CONFIG) return updateGoogleSiteConfig(request, env, current, enabled);
  if (request.method !== "GET") return json({ error: "지원하지 않는 요청입니다." }, 405);
  const client = enabled ? await googleSiteClient(env) : null;
  const owner = googleSiteOwner(client, env);
  if (!owner) return json({ error: "관리자 화면에서 Google OAuth 설정을 저장해 주세요." }, 503);
  if (current && (current.id !== owner.id || current.email !== owner.email)) return json({ error: "지정된 관리자 계정으로 접속해 주세요." }, 403);
  const redirectUri = env.DORTORY_SITE_ORIGIN + SITE_GOOGLE_CALLBACK;
  if (path !== SITE_GOOGLE_CALLBACK) {
    const mail = path === "/auth/google/mail/start";
    if (mail && (!current || !await activeAdmin(request, env, owner))) return json({ error: "업무함을 열고 Gmail을 연결해 주세요." }, 403);
    const random = () => bridgeBase64(crypto.getRandomValues(new Uint8Array(32)));
    const flow = { ownerId: owner.id, version: client.version, state: random(), nonce: random(), verifier: random(),
      expires: Date.now() + SITE_GOOGLE_FLOW_SECONDS * 1000, admin: mail ? adminToken(request) : null };
    const challenge = bridgeBase64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(flow.verifier))));
    const location = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    location.search = new URLSearchParams({ client_id: client.clientId, redirect_uri: redirectUri, response_type: "code",
      scope: "openid email profile" + (mail ? " " + SITE_GOOGLE_SCOPE : ""), state: flow.state, nonce: flow.nonce,
      code_challenge: challenge, code_challenge_method: "S256",
      prompt: mail ? "consent" : "select_account", ...(mail ? { access_type: "offline", login_hint: owner.email } : {}) });
    return googleSiteRedirect(location.href, googleSiteFlowCookie(await sealGoogleSiteData(env, "flow", flow), SITE_GOOGLE_FLOW_SECONDS));
  }
  const match = request.headers.get("Cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(SITE_GOOGLE_COOKIE + "="));
  const flow = await openGoogleSiteData(env, "flow", match?.slice(SITE_GOOGLE_COOKIE.length + 1));
  const finish = (status, ...cookies) => googleSiteRedirect("/#/staff?google=" + status, googleSiteFlowCookie("", 0), ...cookies);
  if (!flow || flow.ownerId !== owner.id || flow.version !== client.version || flow.expires <= Date.now()
    || flow.state !== url.searchParams.get("state")) return finish("error");
  if (url.searchParams.has("error")) return finish("cancelled");
  const code = url.searchParams.get("code");
  if (!code || code.length > 3000) return finish("error");
  try {
    let mailRequest;
    if (flow.admin) {
      const headers = new Headers(request.headers);
      headers.set("Cookie", ADMIN_COOKIE + "=" + flow.admin);
      headers.set("oai-authenticated-user-id", owner.id);
      headers.set("oai-authenticated-user-email", owner.email);
      mailRequest = new Request(request.url, { headers });
      if (!await activeAdmin(mailRequest, env, owner)) return finish("error");
    }
    const exchange = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", redirect: "error", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: client.clientId, client_secret: client.clientSecret,
        redirect_uri: redirectUri, grant_type: "authorization_code", code_verifier: flow.verifier }), signal: AbortSignal.timeout(8000),
    });
    if (!exchange.ok) throw new Error("Google authorization failed");
    const tokens = await exchange.json();
    if (await verifyGoogleSiteIdentity(tokens.id_token, client.clientId, flow.nonce) !== owner.email
      || (await googleSiteClient(env))?.version !== client.version) throw new Error("Google account or configuration changed");
    if (mailRequest) {
      if (typeof tokens.scope !== "string" || !tokens.scope.split(/\s+/).includes(SITE_GOOGLE_SCOPE)) throw new Error("Missing Gmail send scope");
      const result = await configureGmail(env, mailRequest, owner, tokens.refresh_token, { id: client.clientId, secret: client.clientSecret });
      if (!result.ok) throw new Error("Gmail account rejected");
      return finish("connected");
    }
    const session = await prepareAdminSession(env, owner);
    const digest = await tokenDigest(session.token);
    await env.DB.batch([...session.statements,
      env.DB.prepare("DELETE FROM dortory_host_sessions WHERE session_key LIKE 'site-google:%' AND expires_at<=?").bind(Date.now()),
      env.DB.prepare("INSERT INTO dortory_host_sessions(session_key, contents, expires_at) VALUES (?, ?, ?)")
        .bind(SITE_GOOGLE_SESSION + digest, client.version, session.expires),
      auditStatement(env.DB, owner, "auth.google.login")]);
    return finish("login", adminCookie(session.token, ADMIN_SESSION_SECONDS));
  } catch {
    await recordAudit(env, owner, flow.admin ? "mail.connect" : "auth.google.login", "", "failed");
    return finish("error");
  }
}
