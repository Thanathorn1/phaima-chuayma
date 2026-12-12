// Lists Thai text in the dashboard code (app, components, lib, utils) that has no English in lib/i18n/en.ts.
// usage: node scripts/i18n-missing.cjs   (then add the lines it prints to EXACT / TEMPLATES in lib/i18n/en.ts)
const path = require("path");
const fs = require("fs");
const root = path.join(__dirname, "..");
const ts = require(path.join(root, "node_modules/typescript"));
const TH = /[฀-๿]/;
const out = { exact: {}, templates: {} }; // text -> [files]

function add(map, s, file) {
  (map[s] ||= new Set()).add(file);
}

function walk(dir, acc) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (/\.(tsx?|)$/.test(e.name) && /\.tsx?$/.test(e.name)) acc.push(p);
  }
  return acc;
}

const files = ["app", "components", "lib", "utils"].flatMap((d) => (fs.existsSync(path.join(root, d)) ? walk(path.join(root, d), []) : []));
for (const f of files) {
  const rel = path.relative(root, f);
  const src = fs.readFileSync(f, "utf8");
  if (!TH.test(src) || rel.startsWith("lib/i18n")) continue;
  const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (n) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      if (TH.test(n.text)) for (const line of n.text.split("\n")) if (TH.test(line)) add(out.exact, line.trim(), rel);
    } else if (ts.isJsxText(n)) {
      const t = n.text.replace(/\s+/g, " ").trim();
      if (TH.test(t)) add(out.exact, t, rel);
    } else if (ts.isTemplateExpression(n)) {
      let s = n.head.text;
      for (const sp of n.templateSpans) s += "{}" + sp.literal.text;
      if (TH.test(s)) for (const line of s.split("\n")) if (TH.test(line)) add(line.includes("{}") ? out.templates : out.exact, line.trim(), rel);
      // nested templates inside spans still visited below
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}
const dict = fs.readFileSync(path.join(root, "lib/i18n/en.ts"), "utf8");
const block = (name) => JSON.parse(dict.split(`export const ${name}`)[1].replace(/^[^=]*=\s*/, "").replace(/;\s*(export[\s\S]*)?$/, ""));
const EXACT = block("EXACT");
const TPL = new Set(block("TEMPLATES").map(([th]) => th));
const miss = (m, has) => Object.entries(m).filter(([k]) => !has(k));
const a = miss(out.exact, (k) => k in EXACT);
const b = miss(out.templates, (k) => TPL.has(k));
for (const [k, f] of a) console.log(`EXACT     ${JSON.stringify(k)}  (${[...f].join(", ")})`);
for (const [k, f] of b) console.log(`TEMPLATE  ${JSON.stringify(k)}  (${[...f].join(", ")})`);
console.log(`${a.length + b.length} missing`);
