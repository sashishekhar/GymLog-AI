const { execSync } = require("child_process");
try {
  const o = execSync(
    'tasklist /fi "imagename eq node.exe" /fo csv /nh 2>nul',
  ).toString();
  console.log(o || "none");
} catch (e) {
  console.log("tasklist failed", e.message);
}
