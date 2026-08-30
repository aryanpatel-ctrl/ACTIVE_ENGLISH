const { Pool } = require('pg');
const pool = new Pool({ connectionString: "postgresql://neondb_owner:npg_s2fr6PCWnkqd@ep-mute-base-axj9r57z-pooler.c-4.us-east-2.aws.neon.tech/neondb?sslmode=require" });

async function run() {
  const res = await pool.query("SELECT blocks FROM cms_passages WHERE title ILIKE '%davies%';");
  console.log(JSON.stringify(res.rows[0].blocks, null, 2));
  process.exit(0);
}
run();
