import { spawn } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rootCertificates } from "node:tls";
import { fileURLToPath } from "node:url";

function loadEnvFile(name) {
  const path = join(root, name);
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator <= 0) continue;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

const root = fileURLToPath(new URL("..", import.meta.url));
loadEnvFile(".env");
loadEnvFile(".env.local");

function run(command, args, password) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: "inherit",
      windowsHide: true,
      env: { ...process.env, PGPASSWORD: password },
    });
    child.once("error", reject);
    child.once("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} exited with code ${code ?? "unknown"}`));
    });
  });
}

function databaseIdentity(connectionString) {
  const url = new URL(connectionString);
  return `${url.hostname.toLowerCase()}:${url.port || "5432"}/${url.pathname.replace(/^\//, "")}`;
}

function safeConnection(connectionString, trustedCaBundle) {
  const url = new URL(connectionString);
  const password = decodeURIComponent(url.password);
  url.password = "";
  // Prisma/driver options are not libpq connection URI parameters.
  for (const key of ["schema", "pool_timeout", "connection_limit", "pgbouncer"]) {
    url.searchParams.delete(key);
  }
  // libpq expects a PEM bundle on disk; Node ships a Mozilla CA bundle we can share.
  if (["verify-ca", "verify-full"].includes(url.searchParams.get("sslmode")) && !url.searchParams.has("sslrootcert")) {
    url.searchParams.set("sslrootcert", trustedCaBundle);
  }
  return { connectionString: url.toString(), password };
}

function findPostgresTool(toolName) {
  const executable = `${toolName}${process.platform === "win32" ? ".exe" : ""}`;
  const explicitPath = process.env[toolName === "pg_dump" ? "PG_DUMP_PATH" : "PG_RESTORE_PATH"];
  if (explicitPath) {
    if (!existsSync(explicitPath)) throw new Error(`${toolName} was not found at the configured path.`);
    return explicitPath;
  }

  const pathEntries = (process.env.PATH ?? "").split(process.platform === "win32" ? ";" : ":");
  for (const entry of pathEntries) {
    const candidate = join(entry, executable);
    if (existsSync(candidate)) return candidate;
  }

  const roots = [process.env.PG_BIN_DIR];
  if (process.platform === "win32") {
    roots.push(
      ...(process.env.ProgramFiles ? [join(process.env.ProgramFiles, "PostgreSQL")] : []),
      ...(process.env["ProgramFiles(x86)"] ? [join(process.env["ProgramFiles(x86)"], "PostgreSQL")] : []),
      "C:\\PostgreSQL",
    );
  }
  for (const rootPath of roots.filter(Boolean)) {
    if (!existsSync(rootPath)) continue;
    const versions = readdirSync(rootPath, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(rootPath, entry.name, "bin", executable));
    for (const candidate of versions.reverse()) {
      if (existsSync(candidate)) return candidate;
    }
  }
  throw new Error(`${toolName} was not found. Add PostgreSQL's bin folder to PATH or set ${toolName === "pg_dump" ? "PG_DUMP_PATH" : "PG_RESTORE_PATH"}.`);
}

async function main() {
  if (!process.argv.includes("--replace-target")) {
    throw new Error("Refusing to copy: pass --replace-target to confirm that the secondary database may be overwritten.");
  }

  const source = process.env.DIRECT_URL || process.env.DATABASE_URL;
  const targets = ["INDIRECT_INTERNAL_URL", "INDIRECT_EXTERNAL_URL"]
    .filter((name) => process.env[name])
    .map((name) => ({ name, url: process.env[name] }));
  const selectedName = process.argv.find((arg) => arg.startsWith("--target="))?.slice("--target=".length);
  let target;
  if (selectedName) {
    target = targets.find((entry) => entry.name === selectedName);
    if (!target) {
      throw new Error(`The selected target ${selectedName} is not set. Choose an INDIRECT_INTERNAL_URL or INDIRECT_EXTERNAL_URL present in .env.`);
    }
  } else if (targets.length === 1) {
    target = targets[0];
  } else if (targets.length > 1) {
    throw new Error("Both indirect URLs are configured. Choose one explicitly with --target=INDIRECT_INTERNAL_URL or --target=INDIRECT_EXTERNAL_URL.");
  } else if (process.env.SECONDARY_DATABASE_URL) {
    target = { name: "SECONDARY_DATABASE_URL", url: process.env.SECONDARY_DATABASE_URL };
  }

  if (!source || !target) {
    throw new Error("Set DATABASE_URL (or DIRECT_URL) and at least one of INDIRECT_INTERNAL_URL or INDIRECT_EXTERNAL_URL in .env.");
  }
  if (databaseIdentity(source) === databaseIdentity(target.url)) {
    throw new Error("Source and secondary URLs point to the same database. No data was changed.");
  }

  const workDir = await mkdtemp(join(tmpdir(), "smart-hr-db-copy-"));
  const dumpPath = join(workDir, "database.dump");
  try {
    const trustedCaBundle = join(workDir, "trusted-roots.pem");
    await (await import("node:fs/promises")).writeFile(trustedCaBundle, `${rootCertificates.join("\n")}\n`, { mode: 0o600 });
    const pgDump = findPostgresTool("pg_dump");
    const pgRestore = findPostgresTool("pg_restore");
    const sourceConnection = safeConnection(source, trustedCaBundle);
    const targetConnection = safeConnection(target.url, trustedCaBundle);
    console.log("Creating a PostgreSQL snapshot from the current database...");
    await run(pgDump, ["--format=custom", "--no-owner", "--no-privileges", "--file", dumpPath, sourceConnection.connectionString], sourceConnection.password);
    console.log(`Restoring the snapshot to ${target.name} (matching objects on the target will be replaced)...`);
    await run(pgRestore, ["--clean", "--if-exists", "--no-owner", "--no-privileges", "--exit-on-error", "--dbname", targetConnection.connectionString, dumpPath], targetConnection.password);
    console.log("Database copy completed.");
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`[db-replicate] ${error.message}`);
  process.exitCode = 1;
});
