// Chạy trên M1: đọc log build từ stdin, giải mã bằng ~/kai-web/tmp/envgrab.key, in KEY=VALUE (để pipe vào setenv).
// Tham số --only-empty <envfile>: chỉ in các khoá đang trống trong file env.
const c = require("crypto"), fs = require("fs"), os = require("os");
const log = fs.readFileSync(0, "utf8");
const parts = [...log.matchAll(/ENVGRAB:(\d{3}):([A-Za-z0-9+/=]+)/g)].sort((a, b) => a[1] - b[1]);
const seen = new Map(); for (const m of parts) seen.set(m[1], m[2]);
if (!seen.size) { console.error("không thấy ENVGRAB trong log"); process.exit(1); }
const j = JSON.parse(Buffer.from([...seen.values()].join(""), "base64").toString());
const priv = fs.readFileSync(os.homedir() + "/kai-web/tmp/envgrab.key");
const aes = c.privateDecrypt({ key: priv, oaepHash: "sha256" }, Buffer.from(j.k, "base64"));
const d = c.createDecipheriv("aes-256-gcm", aes, Buffer.from(j.iv, "base64"));
d.setAuthTag(Buffer.from(j.t, "base64"));
const env = JSON.parse(Buffer.concat([d.update(Buffer.from(j.c, "base64")), d.final()]).toString());
let only = null;
const i = process.argv.indexOf("--only-empty");
if (i > 0) {
  only = new Set();
  for (const l of fs.readFileSync(process.argv[i + 1], "utf8").split("\n")) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[2].replace(/["']/g, "") === "") only.add(m[1]);
  }
}
for (const [k, v] of Object.entries(env)) if (!only || only.has(k)) { if (/\n/.test(v)) { console.error("bỏ qua " + k + " (nhiều dòng)"); continue; } console.log(k + "=" + v); }
