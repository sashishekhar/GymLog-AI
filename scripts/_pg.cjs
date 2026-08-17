const { Client } = require("pg");
const fs = require("fs");
const env = fs.readFileSync(".env", "utf8");
const m = env.match(/DATABASE_URL="([^"]+)"/);
const cs = m[1];
(async () => {
  const c = new Client({ connectionString: cs });
  await c.connect();
  const pub = await c.query(
    'SELECT count(*) FROM "Exercise" WHERE "isPublic"=true',
  );
  const users = await c.query(
    'SELECT id, "externalId", email, "createdAt" FROM "User" ORDER BY "createdAt" DESC LIMIT 4',
  );
  console.log("PUBLIC_EX:", pub.rows[0].count);
  console.log("USERS:", JSON.stringify(users.rows));
  await c.end();
})().catch((e) => {
  console.error("ERR", e.message);
  process.exit(1);
});
