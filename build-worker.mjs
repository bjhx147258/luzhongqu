import { readFile, writeFile, mkdir, rm, copyFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(root, "src");
const dist = path.join(root, "dist");
const read = name => readFile(path.join(src, name), "utf8");

const editor = await read("textfall.html");
const accentStart = editor.indexOf("function accentPositions(");
const accentEnd = editor.indexOf("\n$('autoPick')", accentStart);
const artStart = editor.indexOf("function art(");
const artEnd = editor.indexOf("let hostBackground");
if (accentStart < 0 || accentEnd <= accentStart || artStart < 0 || artEnd < 0 || artEnd <= artStart || accentEnd > artStart) {
  throw new Error("Could not locate the textfall accent helper and drawing functions in src/textfall.html");
}
const accentHelper = editor.slice(accentStart, accentEnd);
const art = editor.slice(artStart, artEnd).replace("function art(", "function textfallArt(");
const bundle = "const textfallSource = " +
  JSON.stringify(editor).replace(/<\//g, "<\\/") + ";\n" + accentHelper + "\n" + art;

const publication = await read("publish.js");
const app = (await read("app.js")).replace("/* BUILD:TEXTFALL */", () => bundle).replace("/* BUILD:PUBLICATION */", () => publication);
if (app.includes("/* BUILD:PUBLICATION */")) throw new Error("Publication build marker was not replaced.");
if (app.includes("/* BUILD:TEXTFALL */")) {
  throw new Error("Textfall build marker was not replaced.");
}

const page = await read("page.html");
const style = await read("style.css");
const html = page
  .replace("<!-- BUILD:STYLE -->", () => "<style>\n" + style + "\n</style>")
  .replace("<!-- BUILD:APP -->", () => "<script>\n" + app + "\n</script>");
if (html.includes("<!-- BUILD:STYLE -->") || html.includes("<!-- BUILD:APP -->")) {
  throw new Error("HTML build markers were not replaced.");
}

await rm(dist, { recursive: true, force: true });
await mkdir(path.join(dist, "后台"), { recursive: true });
await writeFile(path.join(root, "index.html"), html, "utf8");
await writeFile(path.join(dist, "index.html"), html, "utf8");
await copyFile(path.join(root, "auth.js"), path.join(dist, "auth.js"));
await copyFile(path.join(root, "admin.html"), path.join(dist, "admin.html"));
await copyFile(path.join(root, "admin.html"), path.join(dist, "后台", "index.html"));

console.log("Built Worker static assets in dist/");
