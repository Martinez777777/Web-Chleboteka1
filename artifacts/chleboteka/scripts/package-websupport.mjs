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
const generatedDir = path.resolve(projectDir, "..", "..", "generated-artifacts");

if (!existsSync(path.join(publicDir, "index.html"))) {
  throw new Error("Najprv vytvorte frontendový build.");
}

let packageDir = publicDir;
const previewBasePath = (process.env.BASE_PATH ?? "/").replace(/\/+$/, "") || "/";
if (previewBasePath !== "/") {
  packageDir = path.join(projectDir, "dist", "websupport");
  rmSync(packageDir, { recursive: true, force: true });
  execFileSync(
    "pnpm",
    ["exec", "vite", "build", "--config", "vite.config.ts", "--outDir", packageDir, "--emptyOutDir"],
    {
      cwd: projectDir,
      env: { ...process.env, BASE_PATH: "/", NODE_ENV: "production" },
    },
  );
}

mkdirSync(packageDir, { recursive: true });
mkdirSync(generatedDir, { recursive: true });

cpSync(path.join(projectDir, "server"), path.join(packageDir, "server"), {
  recursive: true,
  filter: (source) =>
    !path.relative(path.join(projectDir, "server"), source).split(path.sep).includes("data"),
});
cpSync(path.join(projectDir, "config.example.php"), path.join(packageDir, "config.example.php"));
cpSync(path.join(projectDir, "README-SK.md"), path.join(packageDir, "README-SK.md"));
cpSync(path.join(projectDir, "server", "schema.mysql.sql"), path.join(packageDir, "schema.mysql.sql"));
cpSync(path.join(projectDir, "websupport", ".htaccess"), path.join(packageDir, ".htaccess"));
cpSync(
  path.join(projectDir, "websupport", "uploads", ".htaccess"),
  path.join(packageDir, "uploads", ".htaccess"),
);

const archivePath = path.join(generatedDir, "chleboteka-websupport.zip");
rmSync(archivePath, { force: true });
execFileSync("zip", ["-qr", archivePath, "."], { cwd: packageDir });
cpSync(archivePath, path.join(packageDir, "chleboteka-websupport.zip"));
process.stdout.write(`Websupport ZIP created: ${archivePath}\n`);
