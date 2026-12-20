import { spawnSync } from "node:child_process";

function run(args) {
  const result = spawnSync("npx", args, { encoding: "utf8", shell: process.platform === "win32" });
  process.stdout.write(result.stdout || "");
  process.stderr.write(result.stderr || "");
  if (result.status !== 0) {
    const tail = `${result.stdout || ""}\n${result.stderr || ""}`.trim().split("\n").slice(-40).join("\n");
    if (process.env.GITHUB_ACTIONS) {
      const escaped = tail.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
      console.log(`::error title=Build gagal::${escaped}`);
    }
    process.exit(result.status ?? 1);
  }
}

run(["prisma", "generate"]);
run(["next", "build"]);
