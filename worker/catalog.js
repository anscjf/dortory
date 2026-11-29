async function lookupCatalogWorkplace(db, id) {
  const saved = await db.prepare("SELECT contents FROM dortory_workplaces WHERE id=?").bind(id).first();
  if (saved) return JSON.parse(saved.contents);
  const imported = await db.prepare("SELECT imported_at FROM dortory_catalog_imports WHERE dataset='workplaces'").first();
  const snapshot = SITE_FILES["/workplaces.json"];
  if (imported || !snapshot) return null;
  const bytes = Uint8Array.from(atob(snapshot[1]), (character) => character.charCodeAt(0));
  const stream = new Response(bytes).body.pipeThrough(new DecompressionStream("gzip"));
  const { workplaces } = await new Response(stream).json();
  return workplaces.find((row) => row.id === id) ?? null;
}

async function catalogDatabaseView(request, env) {
  if (request.method !== "GET") return json({ error: "조회 요청을 확인해 주세요." }, 405);
  const url = new URL(request.url);
  const workplaces = url.pathname === "/api/workplaces";
  const params = url.searchParams;
  const filters = [];
  const values = [];
  const query = (params.get("q") || "").trim().slice(0, 120);
  if (query) {
    filters.push("(name LIKE ? ESCAPE '\\' OR address LIKE ? ESCAPE '\\')");
    const escaped = "%" + query.replace(/[\\%_]/g, (value) => "\\" + value) + "%";
    values.push(escaped, escaped);
  }
  const region = params.get("region");
  if (region) { filters.push((workplaces ? "district" : "region") + "=?"); values.push(region); }
  const kind = params.get("kind");
  if (kind && kind !== "all") { filters.push((workplaces ? "industry" : "record_type") + "=?"); values.push(kind); }
  if (!workplaces && params.get("upper") === "1") { filters.push("floor>=2"); }
  const table = workplaces ? "dortory_workplaces" : "dortory_housing_records";
  const where = filters.length ? " WHERE " + filters.join(" AND ") : "";
  const requested = Number(params.get("limit") || 1000);
  const limit = Number.isSafeInteger(requested) ? Math.max(1, Math.min(5000, requested)) : 1000;
  const requestedOffset = Number(params.get("offset") || 0);
  const offset = Number.isSafeInteger(requestedOffset) ? Math.max(0, requestedOffset) : 0;
  const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM " + table + where).bind(...values).first();
  const result = await env.DB.prepare("SELECT contents FROM " + table + where + " ORDER BY name,id LIMIT ? OFFSET ?")
    .bind(...values, limit, offset).all();
  const dataset = workplaces ? "workplaces" : "housing";
  const imports = await env.DB.prepare("SELECT contents,imported_at FROM dortory_catalog_imports WHERE dataset=?").bind(dataset).first();
  const sources = await env.DB.prepare("SELECT contents FROM dortory_catalog_sources WHERE dataset=? ORDER BY source_date DESC").bind(dataset).all();
  const metadata = imports ? JSON.parse(imports.contents) : {};
  const total = count?.total || 0;
  return json({ ...metadata, importedAt: imports?.imported_at, total, limit, offset,
    [workplaces ? "workplaces" : "records"]: result.results.map((row) => JSON.parse(row.contents)),
    sources: sources.results.map((row) => JSON.parse(row.contents)),
    nextOffset: offset + limit < total ? offset + limit : null });
}
