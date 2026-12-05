// Chạy TRONG build preview trên Vercel: mã hoá env (AES-256-GCM + RSA-OAEP bằng khoá công khai của M1) rồi in ra log.
// Không in giá trị thô. Giải mã bằng decrypt.js trên M1.
const c = require("crypto"), fs = require("fs");
const keys = fs.readFileSync("keys.txt", "utf8").split(/\s+/).filter(Boolean);
const o = {};
for (const k of keys) if (process.env[k]) o[k] = process.env[k];
console.log("ENVGRAB_KEYS:" + Object.keys(o).join(","));
const aes = c.randomBytes(32), iv = c.randomBytes(12), ci = c.createCipheriv("aes-256-gcm", aes, iv);
const ct = Buffer.concat([ci.update(JSON.stringify(o)), ci.final()]);
const ek = c.publicEncrypt({ key: fs.readFileSync("pub.pem"), oaepHash: "sha256" }, aes);
const p = Buffer.from(JSON.stringify({ k: ek.toString("base64"), iv: iv.toString("base64"), t: ci.getAuthTag().toString("base64"), c: ct.toString("base64") })).toString("base64");
for (let i = 0; i < p.length; i += 400) console.log("ENVGRAB:" + String(i / 400).padStart(3, "0") + ":" + p.slice(i, i + 400));
console.log("ENVGRAB_END");
