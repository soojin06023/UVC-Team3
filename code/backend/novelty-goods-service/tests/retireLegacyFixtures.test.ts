import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';

const migration = (name: string) => readFileSync(new URL(`../prisma/migrations/${name}/migration.sql`, import.meta.url), 'utf8');
const legacy = Array.from({ length: 9 }, (_, i) => `SUP-010${i + 1}`);
const retained = ['SUP-W0001', 'SUP-CI-1234ABCD', 'SUP-0110', 'SUP-DEMO-QUALITY_ISSUE-TEST'];
function createDb() {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec(migration('20261207205327_init'));
  db.exec(migration('20261215190000_exception_affected_quantity'));
  return db;
}
function retire(db: Database.Database) {
  db.exec(migration('20261215210000_retire_legacy_supplier_fixtures'));
}

describe('retire legacy supplier fixtures', () => {
  it('removes exactly the reserved static orders and their children, preserving all other records', () => {
    const db = createDb();
    try {
      for (const id of [...legacy, ...retained]) {
        db.prepare(`INSERT INTO SupplierOrder (id, updatedAt) VALUES (?, CURRENT_TIMESTAMP)`).run(id);
        const line = db.prepare(`INSERT INTO SupplierOrderLine (supplierOrderId, sku, orderedQuantity) VALUES (?, 'TEST-SKU', 10)`).run(id);
        db.prepare(`INSERT INTO SupplierException (supplierOrderId, orderLineId, type, description, affectedQuantity) VALUES (?, ?, 'QUALITY_ISSUE', 'Test issue', 2)`).run(id, line.lastInsertRowid);
        db.prepare(`INSERT INTO SupplierShipment (id, supplierOrderId, deliveryReference) VALUES (?, ?, ?)`).run(`SHIP-${id}`, id, `DEL-${id}`);
      }
      const snapshots = ['SupplierOrder', 'SupplierOrderLine', 'SupplierException', 'SupplierShipment'].map(table => {
        const key = table === 'SupplierOrder' ? 'id' : 'supplierOrderId';
        const read = () => db.prepare(`SELECT * FROM ${table} ORDER BY id`).all();
        return { read, expected: read().filter(row => retained.includes(String((row as Record<string, unknown>)[key]))) };
      });
      retire(db);
      for (const { read, expected } of snapshots) expect(read()).toEqual(expected);
      expect(db.pragma('foreign_key_check')).toEqual([]);
    } finally { db.close(); }
  });
  it('works on an empty database and is safe if already applied', () => {
    const db = createDb();
    try {
      retire(db);
      retire(db);
      expect(db.prepare('SELECT count(*) AS count FROM SupplierOrder').get()).toEqual({ count: 0 });
    } finally { db.close(); }
  });
});
