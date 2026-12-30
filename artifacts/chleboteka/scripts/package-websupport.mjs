import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(scriptsDir, "..");
const publicDir = path.join(projectDir, "dist", "public");
const stagingDir = path.join(projectDir, "dist", "websupport");
const generatedDir = path.resolve(projectDir, "..", "..", "generated-artifacts");

if (!existsSync(path.join(publicDir, "index.html"))) {
  throw new Error("Najprv vytvorte frontendový build (npm run build).");
}

rmSync(stagingDir, { recursive: true, force: true });
mkdirSync(stagingDir, { recursive: true });
mkdirSync(generatedDir, { recursive: true });

const previewBasePath = (process.env.BASE_PATH ?? "/").replace(/\/+$/, "") || "/";
if (previewBasePath !== "/") {
  execFileSync(
    "npx",
    ["vite", "build", "--config", "vite.config.ts", "--outDir", stagingDir, "--emptyOutDir"],
    {
      cwd: projectDir,
      env: { ...process.env, BASE_PATH: "/", NODE_ENV: "production" },
    },
  );
} else {
  cpSync(publicDir, stagingDir, {
    recursive: true,
    filter: (source) => !source.endsWith(".zip"),
  });
}

const serverDir = path.join(projectDir, "server");
cpSync(serverDir, path.join(stagingDir, "server"), {
  recursive: true,
  filter: (source) => {
    const rel = path.relative(serverDir, source);
    if (!rel) return true;
    const parts = rel.split(path.sep);
    if (parts.includes("data")) return false;
    if (rel === "index.ts" || rel === "node-sqlite.d.ts") return false;
    return true;
  },
});

cpSync(path.join(projectDir, "config.example.php"), path.join(stagingDir, "config.example.php"));
cpSync(path.join(projectDir, "README-SK.md"), path.join(stagingDir, "README-SK.md"));
cpSync(path.join(projectDir, "server", "schema.mysql.sql"), path.join(stagingDir, "schema.mysql.sql"));
cpSync(path.join(projectDir, "websupport", ".htaccess"), path.join(stagingDir, ".htaccess"));
cpSync(
  path.join(projectDir, "websupport", "uploads", ".htaccess"),
  path.join(stagingDir, "uploads", ".htaccess"),
);

const archivePath = path.join(generatedDir, "chleboteka-websupport.zip");
rmSync(archivePath, { force: true });

let hasZipCli = false;
try {
  execFileSync("zip", ["-v"], { stdio: "ignore" });
  hasZipCli = true;
} catch {
  hasZipCli = false;
}

if (hasZipCli) {
  execFileSync("zip", ["-qr", archivePath, "."], { cwd: stagingDir });
} else {
  const pyScript = [
    "import os, sys, zipfile",
    "src, dst = sys.argv[1], sys.argv[2]",
    "with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as zf:",
    "    for root, dirs, files in os.walk(src):",
    "        dirs.sort()",
    "        for d in dirs:",
    "            full = os.path.join(root, d)",
    "            rel = os.path.relpath(full, src).replace(os.sep, '/') + '/'",
    "            zf.write(full, rel)",
    "        for f in sorted(files):",
    "            full = os.path.join(root, f)",
    "            rel = os.path.relpath(full, src).replace(os.sep, '/')",
    "            zf.write(full, rel)",
  ].join("\n");
  execFileSync("python3", ["-c", pyScript, stagingDir, archivePath]);
}

rmSync(stagingDir, { recursive: true, force: true });
process.stdout.write(`Websupport ZIP created: ${archivePath}\n`);
