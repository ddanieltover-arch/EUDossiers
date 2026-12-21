import 'dotenv/config';
import { INITIAL_PRODUCTS } from '../../src/data/mockData';
import { getSql } from '../../src/server/db';

async function main() {
  if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL) {
    console.log('DATABASE_URL not set; skipping Neon DB price sync.');
    return;
  }
  const sql = getSql();
  let updated = 0;
  for (const p of INITIAL_PRODUCTS) {
    await sql`
      UPDATE products
      SET price_eur = ${p.priceEUR},
          original_price_eur = ${p.originalPriceEUR ?? null}
      WHERE id = ${p.id}
    `;
    updated++;
  }
  console.log(`Synced ${updated} product prices to Neon Postgres.`);
}

main().catch((err) => {
  console.warn('Neon DB price sync warning:', err instanceof Error ? err.message : err);
});
