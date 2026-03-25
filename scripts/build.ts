import { $ } from "bun";

console.log("Building frontend...");

// Build admin app
await Bun.build({
  entrypoints: ["./public/src/admin/app.ts"],
  outdir: "./public/src/admin",
  target: "browser",
  format: "esm",
  minify: true,
  naming: "[name].[ext]",
});

// Build board app
await Bun.build({
  entrypoints: ["./public/src/board/app.ts"],
  outdir: "./public/src/board",
  target: "browser",
  format: "esm",
  minify: true,
  naming: "[name].[ext]",
});

console.log("Build complete!");
