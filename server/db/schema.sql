-- Ping Dashboard schema
-- Three tables: devices (inventory), device_compliance (derived state), sync_logs (run history)

CREATE TABLE IF NOT EXISTS devices (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_name   TEXT NOT NULL,
  os_type       TEXT,
  os_version    TEXT,
  serial_number TEXT,
  mac_address   TEXT,
  last_seen     TIMESTAMPTZ,
  match_key     TEXT UNIQUE NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS device_compliance (
  device_id         UUID PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE,
  compliance_status TEXT NOT NULL DEFAULT 'non-compliant',
  has_sophos        BOOLEAN NOT NULL DEFAULT false,
  has_rapid7        BOOLEAN NOT NULL DEFAULT false,
  has_entra         BOOLEAN NOT NULL DEFAULT false,
  has_intune        BOOLEAN NOT NULL DEFAULT false,
  has_ninjaone      BOOLEAN NOT NULL DEFAULT false,
  missing_apps      TEXT,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sync_logs (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  status              TEXT NOT NULL,
  device_count        INTEGER DEFAULT 0,
  compliant_count     INTEGER DEFAULT 0,
  non_compliant_count INTEGER DEFAULT 0,
  error               TEXT,
  sync_start          TIMESTAMPTZ,
  sync_end            TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_compliance_status ON device_compliance(compliance_status);
CREATE INDEX IF NOT EXISTS idx_compliance_missing ON device_compliance(missing_apps);
CREATE INDEX IF NOT EXISTS idx_sync_logs_created ON sync_logs(created_at DESC);
