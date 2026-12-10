// Internet Radio by DJ Jules - "now playing" lookup for the Vercel version.
// GET /api/meta?url=<stream url>  ->  { artist, title, via }  (or {} if nothing found)
// It only returns the parsed song title, never the stream itself or raw page content.

const dns = require("dns").promises;
const net = require("net");

const UA = "InternetRadioByDJJules/1.0";

function isPrivateIP(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") ||
    v.startsWith("fe80") || v.startsWith("::ffff:127.") || v.startsWith("::ffff:10.") ||
    v.startsWith("::ffff:192.168.");
}

async function safeURL(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (u.username || u.password) return null;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^localhost$/i.test(host)) return null;
  try {
    const addrs = await dns.lookup(host, { all: true });
    if (!addrs.length || addrs.some(a => isPrivateIP(a.address))) return null;
  } catch { return null; }
  return u;
}

function splitTrack(t) {
  t = String(t || "").replace(/\s+/g, " ").trim();
  if (!t || /^(-|unknown|n\/a|null|undefined)$/i.test(t)) return null;
  const i = t.indexOf(" - ");
  return i > 0 ? { artist: t.slice(0, i).trim(), title: t.slice(i + 3).trim() } : { artist: "", title: t };
}

async function getJSON(url, ms) {
  const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(ms), redirect: "manual" });
  if (!r.ok) throw new Error("bad status");
  const text = await r.text();
  if (text.length > 512 * 1024) throw new Error("too big");
  return JSON.parse(text);
}

async function icecast(u) {
  const j = await getJSON(u.origin + "/status-json.xsl", 3500);
  let src = j.icestats && j.icestats.source;
  if (!src) return null;
  if (!Array.isArray(src)) src = [src];
  const s = src.find(x => { try { return new URL(x.listenurl).pathname === u.pathname; } catch { return false; } }) ||
    (src.length === 1 ? src[0] : null);
  if (!s) return null;
  if (s.artist && s.title) return { artist: String(s.artist), title: String(s.title) };
  return splitTrack(s.title || s.yp_currently_playing);
}

async function shoutcast(u) {
  const j = await getJSON(u.origin + "/stats?sid=1&json=1", 3500);
  return splitTrack(j.songtitle);
}

// Read the stream just far enough to reach the first in-band ICY metadata block, then hang up.
async function icy(u) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(u.href, { headers: { "Icy-MetaData": "1", "User-Agent": UA }, signal: ctl.signal, redirect: "manual" });
    const mi = +r.headers.get("icy-metaint");
    if (!r.ok || !mi || mi > 256 * 1024 || !r.body) return null;
    const rd = r.body.getReader();
    let skip = mi, need = -1, buf = [], total = 0;
    for (;;) {
      const { value, done } = await rd.read();
      if (done) return null;
      total += value.length;
      if (total > mi * 3 + 16384) return null;
      let i = 0;
      while (i < value.length) {
        if (skip > 0) { const n = Math.min(skip, value.length - i); skip -= n; i += n; continue; }
        if (need < 0) { need = value[i++] * 16; if (need === 0) { skip = mi; need = -1; } continue; }
        const n = Math.min(need - buf.length, value.length - i);
        for (let k = 0; k < n; k++) buf.push(value[i + k]);
        i += n;
        if (buf.length >= need) {
          const bytes = Buffer.from(buf);
          let txt = bytes.toString("utf8");
          if (txt.includes("�")) txt = bytes.toString("latin1");
          const m = txt.match(/StreamTitle='([\s\S]*?)';/);
          if (m) { rd.cancel().catch(() => {}); return splitTrack(m[1]); }
          buf = []; need = -1; skip = mi;
        }
      }
    }
  } catch { return null; }
  finally { clearTimeout(timer); ctl.abort(); }
}

module.exports = async (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", "*"); // lets the single-file radio use this helper
  const u = await safeURL(req.query && req.query.url);
  if (!u) { res.status(400).send(JSON.stringify({ error: "bad url" })); return; }
  for (const [name, fn] of [["icecast", icecast], ["shoutcast", shoutcast], ["icy", icy]]) {
    try {
      const t = await fn(u);
      if (t && (t.title || t.artist)) {
        res.setHeader("Cache-Control", "public, s-maxage=10, stale-while-revalidate=20");
        res.status(200).send(JSON.stringify({ artist: t.artist || "", title: t.title || "", via: name }));
        return;
      }
    } catch { /* try the next method */ }
  }
  res.setHeader("Cache-Control", "public, s-maxage=30");
  res.status(200).send(JSON.stringify({}));
};
