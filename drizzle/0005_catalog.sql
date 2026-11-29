CREATE TABLE IF NOT EXISTS dortory_catalog_sources (
  id TEXT PRIMARY KEY NOT NULL,
  dataset TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  source_date TEXT,
  contents TEXT NOT NULL,
  imported_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS dortory_housing_records (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  region TEXT NOT NULL,
  record_type TEXT NOT NULL,
  availability TEXT NOT NULL,
  floor REAL,
  longitude REAL,
  latitude REAL,
  source_id TEXT NOT NULL,
  contents TEXT NOT NULL,
  imported_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS dortory_housing_region_type ON dortory_housing_records(region, record_type);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS dortory_housing_coordinates ON dortory_housing_records(longitude, latitude);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS dortory_workplaces (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  district TEXT NOT NULL,
  industry TEXT NOT NULL,
  work_area TEXT NOT NULL,
  longitude REAL,
  latitude REAL,
  source_id TEXT NOT NULL,
  contents TEXT NOT NULL,
  imported_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS dortory_workplace_district_industry ON dortory_workplaces(district, industry);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS dortory_catalog_imports (
  dataset TEXT PRIMARY KEY NOT NULL,
  digest TEXT NOT NULL,
  record_count INTEGER NOT NULL,
  contents TEXT NOT NULL,
  imported_at TEXT NOT NULL
);
