const { pool } = require('../config/database');
const logger = require('../utils/logger');
const { evaluateCompliance } = require('../utils/complianceHelper');

const platforms = [
  require('./platforms/sophos'),
  require('./platforms/rapid7'),
  require('./platforms/entra'),
  require('./platforms/intune'),
  require('./platforms/ninjaone'),
];

// Resolve a stable identity key for a device record. Prefer serial, then MAC,
// then a normalized hostname. This is what lets the same machine reported by
// five tools collapse into one row.
function matchKey(rec) {
  if (rec.serialNumber) return `sn:${String(rec.serialNumber).toLowerCase().trim()}`;
  if (rec.macAddress) return `mac:${String(rec.macAddress).toLowerCase().replace(/[^a-f0-9]/g, '')}`;
  if (rec.deviceName) return `name:${String(rec.deviceName).toLowerCase().trim()}`;
  return null;
}

class DeviceReconciliation {
  // Pull every platform; tolerate individual failures so one dead API
  // doesn't blank the whole fleet.
  async fetchAll(io) {
    const merged = new Map();
    for (const platform of platforms) {
      if (io) io.emit('sync_progress', { stage: `fetching ${platform.source}` });
      try {
        const records = await platform.fetchDevices();
        for (const rec of records) {
          const key = matchKey(rec);
          if (!key) continue;
          if (!merged.has(key)) {
            merged.set(key, {
              match_key: key,
              device_name: rec.deviceName,
              os_type: rec.osType,
              os_version: rec.osVersion,
              serial_number: rec.serialNumber,
              mac_address: rec.macAddress,
              last_seen: rec.lastSeen,
              sources: new Set(),
            });
          }
          const entry = merged.get(key);
          entry.sources.add(platform.source);
          // Fill in any blanks from later, richer sources.
          entry.device_name = entry.device_name || rec.deviceName;
          entry.os_type = entry.os_type || rec.osType;
          entry.serial_number = entry.serial_number || rec.serialNumber;
          entry.mac_address = entry.mac_address || rec.macAddress;
        }
        logger.info(`${platform.source}: ${records.length} devices`);
      } catch (err) {
        logger.warn(`Skipping ${platform.source}: ${err.message}`);
        if (io) io.emit('sync_progress', { stage: `${platform.source} failed`, error: err.message });
      }
    }
    return merged;
  }

  async syncAllDevices(io) {
    const syncStart = new Date();
    const client = await pool.connect();
    try {
      const merged = await this.fetchAll(io);
      const devices = [];

      await client.query('BEGIN');
      for (const entry of merged.values()) {
        const presence = {
          has_sophos: entry.sources.has('sophos'),
          has_rapid7: entry.sources.has('rapid7'),
          has_entra: entry.sources.has('entra'),
          has_intune: entry.sources.has('intune'),
          has_ninjaone: entry.sources.has('ninjaone'),
        };
        const { compliance_status, missing_apps } = evaluateCompliance(presence);

        const dRes = await client.query(
          `INSERT INTO devices (device_name, os_type, os_version, serial_number, mac_address, last_seen, match_key, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7, now())
           ON CONFLICT (match_key) DO UPDATE SET
             device_name = EXCLUDED.device_name,
             os_type = EXCLUDED.os_type,
             os_version = EXCLUDED.os_version,
             serial_number = EXCLUDED.serial_number,
             mac_address = EXCLUDED.mac_address,
             last_seen = EXCLUDED.last_seen,
             updated_at = now()
           RETURNING id`,
          [entry.device_name, entry.os_type, entry.os_version, entry.serial_number,
            entry.mac_address, entry.last_seen, entry.match_key]
        );
        const deviceId = dRes.rows[0].id;

        await client.query(
          `INSERT INTO device_compliance
             (device_id, compliance_status, has_sophos, has_rapid7, has_entra, has_intune, has_ninjaone, missing_apps, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now())
           ON CONFLICT (device_id) DO UPDATE SET
             compliance_status = EXCLUDED.compliance_status,
             has_sophos = EXCLUDED.has_sophos,
             has_rapid7 = EXCLUDED.has_rapid7,
             has_entra = EXCLUDED.has_entra,
             has_intune = EXCLUDED.has_intune,
             has_ninjaone = EXCLUDED.has_ninjaone,
             missing_apps = EXCLUDED.missing_apps,
             updated_at = now()`,
          [deviceId, compliance_status, presence.has_sophos, presence.has_rapid7,
            presence.has_entra, presence.has_intune, presence.has_ninjaone, missing_apps]
        );

        devices.push({ id: deviceId, compliance_status });
      }
      await client.query('COMMIT');

      const compliant = devices.filter((d) => d.compliance_status === 'compliant').length;
      const syncEnd = new Date();

      await client.query(
        `INSERT INTO sync_logs (status, device_count, compliant_count, non_compliant_count, sync_start, sync_end)
         VALUES ('success', $1, $2, $3, $4, $5)`,
        [devices.length, compliant, devices.length - compliant, syncStart, syncEnd]
      );

      if (io) {
        io.emit('sync_complete', {
          timestamp: syncEnd.toISOString(),
          device_count: devices.length,
          compliant_count: compliant,
          non_compliant_count: devices.length - compliant,
        });
      }
      logger.info(`Sync complete: ${devices.length} devices, ${compliant} compliant`);
      return devices;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      await pool.query(
        `INSERT INTO sync_logs (status, error, sync_start, sync_end) VALUES ('failed', $1, $2, now())`,
        [err.message, syncStart]
      ).catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }
}

module.exports = DeviceReconciliation;
