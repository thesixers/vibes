import fs from "fs";
import path from "path";

const rawArg = process.argv[2];
if (!rawArg) {
  console.error("Usage: node ./bumpVersion.js <version>");
  process.exit(1);
}

const cleanVersion = rawArg.replace(/^v/, "").trim();
if (!/^\d+\.\d+\.\d+/.test(cleanVersion)) {
  console.error(`Invalid version "${rawArg}". Expected semver like 2.1.3 or v2.1.3.`);
  process.exit(1);
}

function updateJsonFile(relPath, updater) {
  const fullPath = path.resolve(".", relPath);
  if (!fs.existsSync(fullPath)) return;
  const parsed = JSON.parse(fs.readFileSync(fullPath, "utf8"));
  updater(parsed);
  fs.writeFileSync(fullPath, `${JSON.stringify(parsed, null, 2)}\n`, "utf8");
  console.log(`Updated version to ${cleanVersion} in ${relPath}`);
}

updateJsonFile("package.json", (pkg) => {
  pkg.version = cleanVersion;
});
updateJsonFile("frontend/package.json", (pkg) => {
  pkg.version = cleanVersion;
});
updateJsonFile("wails.json", (cfg) => {
  cfg.info = { ...(cfg.info || {}), productVersion: cleanVersion };
});
