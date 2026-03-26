console.log("Building frontend...");

const conditions = ["default"];

// Build admin app
await Bun.build({
  entrypoints: ["./public/src/admin/app.ts"],
  outdir: "./public/src/admin",
  target: "browser",
  format: "esm",
  minify: true,
  naming: "[name].[ext]",
  conditions,
});

// Build board app
await Bun.build({
  entrypoints: ["./public/src/board/app.ts"],
  outdir: "./public/src/board",
  target: "browser",
  format: "esm",
  minify: true,
  naming: "[name].[ext]",
  conditions,
});

console.log("Build complete!");
