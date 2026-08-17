const { execSync } = require("child_process");
try {
  const out = execSync(
    "for /f \"tokens=5\" %a in ('netstat -ano ^| findstr :3000 ^| findstr LISTENING') do @echo %a",
  )
    .toString()
    .trim();
  console.log("PIDs on :3000 ->", out);
} catch (e) {
  console.log("netstat err", e.message);
}
