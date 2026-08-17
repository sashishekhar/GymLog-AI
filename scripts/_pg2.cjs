const { Client } = require("pg");
const fs = require("fs");
const env = fs.readFileSync(".env", "utf8");
const cs = env.match(/DATABASE_URL="([^"]+)"/)[1];
(async () => {
  const c = new Client({ connectionString: cs });
  await c.connect();
  const newId = "cmswwabwi000004l74gtcwbf0";
  const ex = await c.query(
    'SELECT count(*) FROM "Exercise" WHERE "userId"=$1 OR "isPublic"=true',
    [newId],
  );
  console.log("NEW USER exercises (public OR own):", ex.rows[0].count);
  const own = await c.query(
    'SELECT count(*) FROM "Exercise" WHERE "userId"=$1',
    [newId],
  );
  console.log("NEW USER own custom:", own.rows[0].count);
  // routine check
  const rt = await c.query(
    'SELECT count(*) FROM "WeeklyRoutine" WHERE "userId"=$1 AND "isActive"=true',
    [newId],
  );
  console.log("NEW USER active routine:", rt.rows[0].count);
  await c.end();
})().catch((e) => {
  console.error("ERR", e.message);
  process.exit(1);
});
