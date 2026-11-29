import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expandHousingAddressTable } from "../site/housing-catalog-data.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const datasets = [
  { key: "housing", file: "housing-research.json", table: "dortory_housing_records", field: "records" },
  { key: "workplaces", file: "workplaces.json", table: "dortory_workplaces", field: "workplaces" },
];

export function importCatalog(connection) {
  connection.exec(readFileSync(resolve(root, "drizzle/0005_catalog.sql"), "utf8"));
  const summaries = [];
  for (const dataset of datasets) {
    const file = resolve(root, "site", dataset.file);
    if (!existsSync(file)) continue;
    const text = readFileSync(file, "utf8");
    const data = expandHousingAddressTable(JSON.parse(text));
    const rows = data[dataset.field];
    if (!Array.isArray(rows)) throw new Error(dataset.file + "의 레코드 배열을 확인해 주세요.");
    if (new Set(rows.map((row) => row.id)).size !== rows.length) throw new Error(dataset.file + "에 중복 ID가 있습니다.");
    const sources = data.sources || [];
    if (!Array.isArray(sources)) throw new Error(dataset.file + "의 출처 배열을 확인해 주세요.");
    const sourceIds = new Set(sources.map((source) => source.id));
    if (sourceIds.size !== sources.length) throw new Error(dataset.file + "에 중복 출처 ID가 있습니다.");
    for (const source of sources) {
      if (!source.id || !source.title || !/^https?:\/\//.test(source.url || "")) throw new Error("출처 ID·제목·URL을 확인해 주세요: " + source.id);
      const collision = connection.prepare("SELECT dataset FROM dortory_catalog_sources WHERE id=? AND dataset<>?").get(source.id, dataset.key);
      if (collision) throw new Error("다른 자료에서 사용하는 출처 ID입니다: " + source.id);
    }
    for (const row of rows) {
      if (!row.id || !row.name || !row.sourceId || !row.sourceUrl) throw new Error("자료 ID·이름·출처가 필요합니다: " + row.id);
      if (!/^https?:\/\//.test(row.sourceUrl)) throw new Error("출처 URL을 확인해 주세요: " + row.id);
      if (!sourceIds.has(row.sourceId)) throw new Error("자료의 출처를 찾지 못했습니다: " + row.id);
    }
    const digest = createHash("sha256").update(text).digest("hex");
    const previous = connection.prepare("SELECT digest FROM dortory_catalog_imports WHERE dataset=?").get(dataset.key);
    if (previous?.digest === digest) {
      summaries.push({ dataset: dataset.key, records: rows.length, updated: false });
      continue;
    }
    const now = new Date().toISOString();
    connection.exec("BEGIN IMMEDIATE");
    try {
      // The exported source list must describe the current snapshot rather than
      // retain references removed from a previous import of this dataset.
      connection.prepare("DELETE FROM dortory_catalog_sources WHERE dataset=?").run(dataset.key);
      const sourceStatement = connection.prepare("INSERT INTO dortory_catalog_sources(id,dataset,title,url,source_date,contents,imported_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET dataset=excluded.dataset,title=excluded.title,url=excluded.url,source_date=excluded.source_date,contents=excluded.contents,imported_at=excluded.imported_at");
      for (const source of sources) {
        sourceStatement.run(source.id, dataset.key, source.title, source.url, source.date || null, JSON.stringify(source), now);
      }
      // Source snapshots replace their imported catalogue atomically. Consultation
      // records, operator annotations and registered inventory live in other tables.
      connection.prepare("DELETE FROM " + dataset.table).run();
      if (dataset.key === "housing") {
        const insert = connection.prepare("INSERT INTO dortory_housing_records(id,name,address,region,record_type,availability,floor,longitude,latitude,source_id,contents,imported_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)");
        for (const row of rows) {
          const floor = row.floor ?? row.floors ?? row.levels;
          insert.run(row.id, row.name, row.address || "", row.region || "", row.type || "building-stock",
            row.availability || "stock", Number.isFinite(Number(floor)) && floor !== null && floor !== undefined ? Number(floor) : null,
            row.lon ?? row.coordinate?.[0] ?? null, row.lat ?? row.coordinate?.[1] ?? null,
            row.sourceId, JSON.stringify(row), now);
        }
      } else {
        const insert = connection.prepare("INSERT INTO dortory_workplaces(id,name,address,district,industry,work_area,longitude,latitude,source_id,contents,imported_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)");
        for (const row of rows) insert.run(row.id, row.name, row.address || "", row.district || "", row.industry || "",
          row.workArea || "", row.lon ?? null, row.lat ?? null, row.sourceId, JSON.stringify(row), now);
      }
      connection.prepare("INSERT INTO dortory_catalog_imports(dataset,digest,record_count,contents,imported_at) VALUES(?,?,?,?,?) ON CONFLICT(dataset) DO UPDATE SET digest=excluded.digest,record_count=excluded.record_count,contents=excluded.contents,imported_at=excluded.imported_at")
        .run(dataset.key, digest, rows.length, JSON.stringify({ asOf: data.asOf, coverage: data.coverage }), now);
      connection.exec("COMMIT");
    } catch (error) {
      connection.exec("ROLLBACK");
      throw error;
    }
    summaries.push({ dataset: dataset.key, records: rows.length, updated: true });
  }
  return summaries;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = resolve(root, process.argv[2] || ".local/dortory.sqlite");
  mkdirSync(dirname(file), { recursive: true });
  const database = new DatabaseSync(file);
  console.log(JSON.stringify({ database: file, imported: importCatalog(database) }, null, 2));
  database.close();
}
