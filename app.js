/* DevToolbox — 22 zero-dependency developer tools
   Author: Priyanshu Kumar · MIT License · 100% client-side */

(() => {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* Helpers                                                            */
  /* ------------------------------------------------------------------ */

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const esc = (s) =>
    String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const bytesToHex = (buf) =>
    Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

  const bytesToB64 = (buf) => {
    let bin = "";
    const arr = new Uint8Array(buf);
    for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
    return btoa(bin);
  };

  const b64ToBytes = (s) => {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };

  const b64urlDecode = (s) => {
    s = String(s).replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    return dec.decode(b64ToBytes(s));
  };

  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 1800);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied to clipboard");
      return true;
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        toast("Copied to clipboard");
      } catch {
        toast("Copy failed — select manually");
      }
      ta.remove();
    }
  }

  function download(name, text, type = "text/plain") {
    const blob = new Blob([text], { type });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function debounce(fn, ms = 220) {
    let id;
    return (...args) => {
      clearTimeout(id);
      id = setTimeout(() => fn(...args), ms);
    };
  }

  const fmtBytes = (n) => {
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(2) + " MB";
  };

  function bindCopy(btn, getValue) {
    if (!btn) return;
    btn.addEventListener("click", () => copyText(getValue()));
  }

  function outBox(id, text = "", cls = "") {
    return `<pre class="out ${cls}" id="${id}" tabindex="0">${esc(text)}</pre>`;
  }

  function table(headers, rows) {
    return (
      `<table class="tbl"><thead><tr>` +
      headers.map((h) => `<th>${esc(h)}</th>`).join("") +
      `</tr></thead><tbody>` +
      rows
        .map(
          (r) =>
            `<tr>` +
            r.map((c) => `<td>${c === null || c === undefined ? "" : esc(c)}</td>`).join("") +
            `</tr>`
        )
        .join("") +
      `</tbody></table>`
    );
  }

  /* ------------------------------------------------------------------ */
  /* Tool registry                                                      */
  /* ------------------------------------------------------------------ */

  const TOOLS = [];

  const tool = (def) => {
    TOOLS.push(def);
    return def;
  };

  /* ------------------------------- JSON ----------------------------- */

  tool({
    id: "json",
    name: "JSON Formatter",
    icon: "{}",
    category: "Data",
    blurb: "Format, minify and validate JSON with exact error positions.",
    keywords: "json formatter beautify pretty minify validate lint",
    view: () => `
      <div class="field-row">
        <button class="btn primary" id="j-format" type="button">Format</button>
        <button class="btn" id="j-min" type="button">Minify</button>
        <button class="btn" id="j-sort" type="button">Sort keys</button>
        <button class="btn ghost" id="j-clear" type="button">Clear</button>
        <button class="btn ghost" id="j-copy" type="button">Copy</button>
        <button class="btn ghost" id="j-dl" type="button">Download</button>
        <span style="flex:1"></span>
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">
          Indent
          <select id="j-indent" style="width:auto;padding:.32rem .5rem">
            <option value="2">2 spaces</option>
            <option value="4">4 spaces</option>
            <option value="tab">Tab</option>
          </select>
        </label>
      </div>
      <div class="grid-2">
        <div>
          <label class="lbl" for="j-in">Input</label>
          <textarea id="j-in" class="code" spellcheck="false" placeholder='{"hello":"world"}'></textarea>
        </div>
        <div>
          <label class="lbl" for="j-out">Output</label>
          <textarea id="j-out" class="code" spellcheck="false" readonly></textarea>
        </div>
      </div>
      <div class="status" id="j-status"></div>
      <p class="hint">Tip: press <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to format. All parsing happens locally.</p>
    `,
    init(root) {
      const input = $("#j-in", root);
      const output = $("#j-out", root);
      const status = $("#j-status", root);

      const indentChar = () => {
        const v = $("#j-indent", root).value;
        return v === "tab" ? "\t" : Number(v);
      };

      function parse() {
        try {
          return { ok: true, value: JSON.parse(input.value) };
        } catch (e) {
          return { ok: false, error: e.message };
        }
      }

      function format(min = false, sort = false) {
        if (!input.value.trim()) {
          output.value = "";
          status.textContent = "";
          return;
        }
        const p = parse();
        if (!p.ok) {
          status.className = "status err";
          status.textContent = "Invalid JSON — " + p.error;
          const pos = /position (\d+)/.exec(p.error);
          if (pos) {
            const i = Number(pos[1]);
            const before = input.value.slice(0, i);
            const line = before.split("\n").length;
            const col = i - before.lastIndexOf("\n");
            status.textContent += ` (line ${line}, column ${col})`;
          }
          return;
        }
        let v = p.value;
        if (sort) v = sortKeys(v);
        output.value = min
          ? JSON.stringify(v)
          : JSON.stringify(v, null, indentChar());
        status.className = "status ok";
        status.textContent = `Valid JSON · ${fmtBytes(new Blob([output.value]).size)}`;
      }

      function sortKeys(v) {
        if (Array.isArray(v)) return v.map(sortKeys);
        if (v && typeof v === "object") {
          const o = {};
          Object.keys(v)
            .sort()
            .forEach((k) => (o[k] = sortKeys(v[k])));
          return o;
        }
        return v;
      }

      $("#j-format", root).onclick = () => format();
      $("#j-min", root).onclick = () => format(true);
      $("#j-sort", root).onclick = () => format(false, true);
      $("#j-clear", root).onclick = () => {
        input.value = "";
        output.value = "";
        status.textContent = "";
      };
      bindCopy($("#j-copy", root), () => output.value);
      $("#j-dl", root).onclick = () => {
        if (!output.value) return toast("Nothing to download");
        download("formatted.json", output.value, "application/json");
      };

      input.addEventListener("input", debounce(() => format(), 350));
      input.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          format();
        }
      });
    },
  });

  /* -------------------------------- JWT ----------------------------- */

  tool({
    id: "jwt",
    name: "JWT Decoder",
    icon: "🔑",
    category: "Web",
    blurb: "Decode header and payload, inspect claims and expiry. Never verifies signatures.",
    keywords: "jwt json web token decode header payload claims bearer",
    view: () => `
      <label class="lbl" for="w-in">Token</label>
      <textarea id="w-in" class="code" spellcheck="false" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."></textarea>
      <div class="field-row" style="margin-top:.7rem">
        <button class="btn primary" id="w-run" type="button">Decode</button>
        <button class="btn ghost" id="w-clear" type="button">Clear</button>
        <span class="hint" style="margin:0">Signature verification requires the secret — this tool only reads the token.</span>
      </div>
      <div class="status" id="w-status"></div>
      <div class="grid-2" style="margin-top:.8rem">
        <div>
          <label class="lbl">Header</label>
          ${outBox("w-head")}
        </div>
        <div>
          <label class="lbl">Payload</label>
          ${outBox("w-pay")}
        </div>
      </div>
      <div id="w-claims" style="margin-top:.9rem"></div>
    `,
    init(root) {
      const input = $("#w-in", root);
      const status = $("#w-status", root);

      function decode() {
        const raw = input.value.trim().replace(/^Bearer\s+/i, "");
        $("#w-claims", root).innerHTML = "";
        if (!raw) {
          status.textContent = "";
          $("#w-head", root).textContent = "";
          $("#w-pay", root).textContent = "";
          return;
        }
        const parts = raw.split(".");
        if (parts.length < 2) {
          status.className = "status err";
          status.textContent = "Not a JWT — expected at least 2 dot-separated segments.";
          return;
        }
        try {
          const header = JSON.parse(b64urlDecode(parts[0]));
          const payload = JSON.parse(b64urlDecode(parts[1]));
          $("#w-head", root).textContent = JSON.stringify(header, null, 2);
          $("#w-pay", root).textContent = JSON.stringify(payload, null, 2);
          status.className = "status ok";
          status.textContent = `Decoded · ${parts.length === 3 ? "signed token" : "unsigned token"}`;

          const rows = [];
          const now = Math.floor(Date.now() / 1000);
          const timeClaims = { exp: "Expires", iat: "Issued at", nbf: "Not before" };
          Object.entries(timeClaims).forEach(([k, label]) => {
            if (typeof payload[k] === "number") {
              const d = new Date(payload[k] * 1000);
              let extra = "";
              if (k === "exp") extra = payload[k] < now ? " · EXPIRED" : " · valid";
              rows.push([label, `${payload[k]} (${d.toLocaleString()})${extra}`]);
            }
          });
          if (rows.length) $("#w-claims", root).innerHTML = table(["Claim", "Value"], rows);
        } catch (e) {
          status.className = "status err";
          status.textContent = "Could not decode: " + e.message;
        }
      }

      $("#w-run", root).onclick = decode;
      $("#w-clear", root).onclick = () => {
        input.value = "";
        decode();
      };
      input.addEventListener("input", debounce(decode, 350));
    },
  });

  /* ------------------------------ Base64 ---------------------------- */

  tool({
    id: "base64",
    name: "Base64 Encode / Decode",
    icon: "64",
    category: "Encoding",
    blurb: "UTF-8 safe Base64 conversion with URL-safe output.",
    keywords: "base64 encode decode btoa atob url safe",
    view: () => `
      <div class="field-row">
        <button class="btn primary" id="b-enc" type="button">Encode</button>
        <button class="btn" id="b-dec" type="button">Decode</button>
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">
          <input type="checkbox" id="b-url"> URL-safe
        </label>
        <span style="flex:1"></span>
        <button class="btn ghost" id="b-copy" type="button">Copy output</button>
      </div>
      <div class="grid-2">
        <div>
          <label class="lbl" for="b-in">Input</label>
          <textarea id="b-in" spellcheck="false" placeholder="Hello, world!"></textarea>
        </div>
        <div>
          <label class="lbl" for="b-out">Output</label>
          <textarea id="b-out" spellcheck="false" readonly></textarea>
        </div>
      </div>
      <div class="status" id="b-status"></div>
      <p class="hint">Base64 is encoding, not encryption. Never use it to protect secrets.</p>
    `,
    init(root) {
      const input = $("#b-in", root);
      const output = $("#b-out", root);
      const status = $("#b-status", root);

      const urlSafe = (s) => s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      const urlUnsafe = (s) => {
        s = s.replace(/-/g, "+").replace(/_/g, "/");
        while (s.length % 4) s += "=";
        return s;
      };

      function encode() {
        try {
          const b = btoa(String.fromCharCode(...enc.encode(input.value)));
          output.value = $("#b-url", root).checked ? urlSafe(b) : b;
          status.className = "status ok";
          status.textContent = fmtBytes(new Blob([output.value]).size) + " output";
        } catch (e) {
          status.className = "status err";
          status.textContent = e.message;
        }
      }

      function decode() {
        try {
          const src = $("#b-url", root).checked ? urlUnsafe(input.value.trim()) : input.value.trim();
          output.value = dec.decode(b64ToBytes(src));
          status.className = "status ok";
          status.textContent = "Decoded " + fmtBytes(new Blob([output.value]).size);
        } catch (e) {
          status.className = "status err";
          status.textContent = "Invalid Base64 input.";
        }
      }

      $("#b-enc", root).onclick = encode;
      $("#b-dec", root).onclick = decode;
      bindCopy($("#b-copy", root), () => output.value);
      input.addEventListener("input", debounce(encode, 300));
    },
  });

  /* -------------------------------- URL ----------------------------- */

  tool({
    id: "url",
    name: "URL Encoder / Decoder",
    icon: "%",
    category: "Encoding",
    blurb: "Percent-encode query values or whole URLs, and decode them back.",
    keywords: "url encode decode percent uri query string escape",
    view: () => `
      <div class="field-row">
        <button class="btn primary" id="u-enc" type="button">Encode component</button>
        <button class="btn" id="u-encall" type="button">Encode full URL</button>
        <button class="btn" id="u-dec" type="button">Decode</button>
        <span style="flex:1"></span>
        <button class="btn ghost" id="u-copy" type="button">Copy output</button>
      </div>
      <div class="grid-2">
        <div>
          <label class="lbl" for="u-in">Input</label>
          <textarea id="u-in" spellcheck="false" placeholder="https://example.com/search?q=hello world&lang=en"></textarea>
        </div>
        <div>
          <label class="lbl" for="u-out">Output</label>
          <textarea id="u-out" spellcheck="false" readonly></textarea>
        </div>
      </div>
      <div class="status" id="u-status"></div>
      <p class="hint">Use <b>component</b> for a single query value, <b>full URL</b> when you want to keep <code>/ : ? & =</code> intact.</p>
    `,
    init(root) {
      const input = $("#u-in", root);
      const output = $("#u-out", root);
      const status = $("#u-status", root);

      const run = (fn, label) => {
        try {
          output.value = fn(input.value);
          status.className = "status ok";
          status.textContent = label;
        } catch {
          status.className = "status err";
          status.textContent = "Malformed input for decoding.";
        }
      };

      $("#u-enc", root).onclick = () => run((s) => encodeURIComponent(s), "Encoded as a component");
      $("#u-encall", root).onclick = () => run((s) => encodeURI(s), "Encoded as a full URL");
      $("#u-dec", root).onclick = () => run((s) => decodeURIComponent(s.replace(/\+/g, " ")), "Decoded");
      bindCopy($("#u-copy", root), () => output.value);
    },
  });

  /* ------------------------------- Hash ----------------------------- */

  tool({
    id: "hash",
    name: "Hash Generator",
    icon: "#",
    category: "Crypto",
    blurb: "SHA-1, SHA-256, SHA-384 and SHA-512 digests in hex or Base64.",
    keywords: "hash sha256 sha512 sha1 digest checksum crypto",
    view: () => `
      <label class="lbl" for="h-in">Text to hash</label>
      <textarea id="h-in" spellcheck="false" placeholder="Type or paste anything…"></textarea>
      <div class="field-row" style="margin-top:.7rem">
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">
          Algorithm
          <select id="h-alg" style="width:auto;padding:.32rem .5rem">
            <option>SHA-256</option>
            <option>SHA-1</option>
            <option>SHA-384</option>
            <option>SHA-512</option>
          </select>
        </label>
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">
          <input type="checkbox" id="h-b64"> Base64 output
        </label>
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">
          <input type="checkbox" id="h-upper"> Uppercase
        </label>
        <span style="flex:1"></span>
        <button class="btn ghost" id="h-copy" type="button">Copy</button>
      </div>
      ${outBox("h-out")}
      <div class="status" id="h-status"></div>
      <p class="hint">Hashes are one-way. For password storage use a dedicated KDF such as Argon2 or bcrypt.</p>
    `,
    init(root) {
      const input = $("#h-in", root);
      const out = $("#h-out", root);
      const status = $("#h-status", root);

      async function run() {
        const alg = $("#h-alg", root).value;
        try {
          const buf = await crypto.subtle.digest(alg, enc.encode(input.value));
          let text = $("#h-b64", root).checked ? bytesToB64(buf) : bytesToHex(buf);
          if ($("#h-upper", root).checked) text = text.toUpperCase();
          out.textContent = text;
          status.className = "status ok";
          status.textContent = `${alg} · ${text.length} characters`;
        } catch {
          status.className = "status err";
          status.textContent = "Hashing failed in this browser context.";
        }
      }

      bindCopy($("#h-copy", root), () => out.textContent);
      input.addEventListener("input", debounce(run, 250));
      $("#h-alg", root).onchange = run;
      $("#h-b64", root).onchange = run;
      $("#h-upper", root).onchange = run;
      run();
    },
  });

  /* ------------------------------- UUID ----------------------------- */

  tool({
    id: "uuid",
    name: "UUID Generator",
    icon: "⧉",
    category: "Generators",
    blurb: "Cryptographically random UUID v4 values, one or thousands.",
    keywords: "uuid guid v4 random id generator bulk",
    view: () => `
      <div class="field-row">
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">
          How many
          <input type="number" id="i-count" value="5" min="1" max="1000" style="width:90px">
        </label>
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">
          <input type="checkbox" id="i-upper"> Uppercase
        </label>
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">
          <input type="checkbox" id="i-nodash"> No dashes
        </label>
        <button class="btn primary" id="i-run" type="button">Generate</button>
        <span style="flex:1"></span>
        <button class="btn ghost" id="i-copy" type="button">Copy all</button>
      </div>
      ${outBox("i-out")}
      <div class="status" id="i-status"></div>
      <p class="hint">UUID v4 uses <code>crypto.randomUUID()</code> when available, otherwise <code>crypto.getRandomValues()</code>.</p>
    `,
    init(root) {
      const out = $("#i-out", root);
      const status = $("#i-status", root);

      function one() {
        if (crypto.randomUUID) return crypto.randomUUID();
        const b = crypto.getRandomValues(new Uint8Array(16));
        b[6] = (b[6] & 0x0f) | 0x40;
        b[8] = (b[8] & 0x3f) | 0x80;
        const h = Array.from(b).map((x) => x.toString(16).padStart(2, "0")).join("");
        return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
      }

      function run() {
        const n = Math.max(1, Math.min(1000, Number($("#i-count", root).value) || 1));
        const upper = $("#i-upper", root).checked;
        const nodash = $("#i-nodash", root).checked;
        const list = Array.from({ length: n }, () => {
          let u = one();
          if (nodash) u = u.replace(/-/g, "");
          if (upper) u = u.toUpperCase();
          return u;
        });
        out.textContent = list.join("\n");
        status.className = "status ok";
        status.textContent = `${n} UUID${n > 1 ? "s" : ""} generated`;
        if (n === 1) copyText(list[0]);
      }

      $("#i-run", root).onclick = run;
      bindCopy($("#i-copy", root), () => out.textContent);
      run();
    },
  });

  /* ----------------------------- Password --------------------------- */

  tool({
    id: "password",
    name: "Password Generator",
    icon: "✦",
    category: "Generators",
    blurb: "Strong random passwords with entropy estimate and no reuse.",
    keywords: "password generator strong random secure passphrase entropy",
    view: () => `
      <div class="field-row">
        <label class="hint" style="display:flex;gap:.5rem;align-items:center;margin:0">
          Length
          <input type="range" id="p-len" min="8" max="64" value="20" style="width:160px">
          <b id="p-lenval">20</b>
        </label>
        <label class="hint" style="display:flex;gap:.35rem;align-items:center;margin:0"><input type="checkbox" id="p-upper" checked> A-Z</label>
        <label class="hint" style="display:flex;gap:.35rem;align-items:center;margin:0"><input type="checkbox" id="p-lower" checked> a-z</label>
        <label class="hint" style="display:flex;gap:.35rem;align-items:center;margin:0"><input type="checkbox" id="p-digit" checked> 0-9</label>
        <label class="hint" style="display:flex;gap:.35rem;align-items:center;margin:0"><input type="checkbox" id="p-sym" checked> !@#$</label>
        <label class="hint" style="display:flex;gap:.35rem;align-items:center;margin:0"><input type="checkbox" id="p-amb"> no look-alikes</label>
      </div>
      <div class="field-row">
        <button class="btn primary" id="p-run" type="button">Generate</button>
        <button class="btn ghost" id="p-copy" type="button">Copy</button>
        <span style="flex:1"></span>
        <span class="pill" id="p-bits">— bits</span>
      </div>
      ${outBox("p-out")}
      <div class="status" id="p-status"></div>
      <p class="hint">Generated locally with <code>crypto.getRandomValues()</code>. Nothing is stored or transmitted.</p>
    `,
    init(root) {
      const out = $("#p-out", root);
      const bitsEl = $("#p-bits", root);
      const status = $("#p-status", root);

      const SETS = {
        upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
        lower: "abcdefghijklmnopqrstuvwxyz",
        digit: "0123456789",
        sym: "!@#$%^&*()-_=+[]{};:,.?/",
      };
      const AMBIG = /[Il1O0o]/g;

      function run() {
        const len = Number($("#p-len", root).value);
        $("#p-lenval", root).textContent = len;
        let pool = "";
        Object.keys(SETS).forEach((k) => {
          if ($("#p-" + k, root).checked) pool += SETS[k];
        });
        if (!pool) {
          out.textContent = "";
          status.className = "status err";
          status.textContent = "Select at least one character set.";
          return;
        }
        if ($("#p-amb", root).checked) pool = pool.replace(AMBIG, "");
        const chars = [];
        const arr = new Uint32Array(len);
        crypto.getRandomValues(arr);
        const max = Math.floor(4294967296 / pool.length) * pool.length;
        for (let i = 0; i < len; i++) {
          let x = arr[i];
          while (x >= max) x = crypto.getRandomValues(new Uint32Array(1))[0];
          chars.push(pool[x % pool.length]);
        }
        const pw = chars.join("");
        out.textContent = pw;
        const bits = Math.round(len * Math.log2(pool.length));
        bitsEl.textContent = bits + " bits";
        status.className = "status " + (bits >= 80 ? "ok" : bits >= 60 ? "warn" : "err");
        status.textContent =
          bits >= 80 ? "Very strong" : bits >= 60 ? "Strong" : "Weak — increase length or character sets";
      }

      $("#p-len", root).oninput = run;
      $("#p-run", root).onclick = run;
      bindCopy($("#p-copy", root), () => out.textContent);
      $$("#p-upper,#p-lower,#p-digit,#p-sym,#p-amb", root).forEach((c) => (c.onchange = run));
      run();
    },
  });

  /* ------------------------------ Regex ----------------------------- */

  tool({
    id: "regex",
    name: "Regex Tester",
    icon: ".*",
    category: "Text",
    blurb: "Test a pattern against sample text, highlight matches and inspect groups.",
    keywords: "regex regular expression test match capture group flags",
    view: () => `
      <label class="lbl" for="r-pat">Pattern</label>
      <div class="field-row">
        <span class="hint" style="font-family:var(--mono);margin:0">/</span>
        <input type="text" id="r-pat" class="grow" placeholder="\\b(\\w+)@(\\w+\\.\\w+)\\b" spellcheck="false">
        <span class="hint" style="font-family:var(--mono);margin:0">/</span>
        <input type="text" id="r-flags" value="gi" style="width:70px" spellcheck="false" aria-label="Flags">
      </div>
      <div class="field-row">
        <span class="hint" style="margin:0">Quick flags:</span>
        <label class="hint" style="display:flex;gap:.3rem;align-items:center;margin:0"><input type="checkbox" data-flag="g" checked> g</label>
        <label class="hint" style="display:flex;gap:.3rem;align-items:center;margin:0"><input type="checkbox" data-flag="i" checked> i</label>
        <label class="hint" style="display:flex;gap:.3rem;align-items:center;margin:0"><input type="checkbox" data-flag="m"> m</label>
        <label class="hint" style="display:flex;gap:.3rem;align-items:center;margin:0"><input type="checkbox" data-flag="s"> s</label>
        <label class="hint" style="display:flex;gap:.3rem;align-items:center;margin:0"><input type="checkbox" data-flag="u"> u</label>
      </div>
      <label class="lbl" for="r-text">Test text</label>
      <textarea id="r-text" spellcheck="false" placeholder="Paste text to search…"></textarea>
      <div class="status" id="r-status"></div>
      <label class="lbl">Highlighted result</label>
      <div class="out" id="r-hl" style="min-height:90px"></div>
      <div id="r-matches" style="margin-top:.8rem"></div>
    `,
    init(root) {
      const pat = $("#r-pat", root);
      const flags = $("#r-flags", root);
      const text = $("#r-text", root);
      const status = $("#r-status", root);

      $$("[data-flag]", root).forEach((cb) => {
        cb.onchange = () => {
          const on = $$("[data-flag]", root)
            .filter((x) => x.checked)
            .map((x) => x.dataset.flag)
            .join("");
          flags.value = on;
          run();
        };
      });

      function run() {
        const hl = $("#r-hl", root);
        const matchesBox = $("#r-matches", root);
        matchesBox.innerHTML = "";
        hl.innerHTML = "";
        if (!pat.value) {
          status.textContent = "";
          hl.textContent = text.value;
          return;
        }
        let re;
        try {
          re = new RegExp(pat.value, flags.value);
        } catch (e) {
          status.className = "status err";
          status.textContent = "Invalid pattern — " + e.message;
          hl.textContent = text.value;
          return;
        }
        const src = text.value;
        const global = re.global;
        if (!global) {
          const m = re.exec(src);
          if (!m) {
            status.className = "status warn";
            status.textContent = "No match";
            hl.textContent = src;
            return;
          }
          hl.innerHTML = highlight(src, [{ index: m.index, text: m[0] }]);
          status.className = "status ok";
          status.textContent = `1 match at index ${m.index}`;
          matchesBox.innerHTML = matchTable([m], 0);
          return;
        }
        const all = [];
        let m;
        let guard = 0;
        while ((m = re.exec(src)) && guard++ < 5000) {
          all.push(m);
          if (m[0] === "") re.lastIndex++;
        }
        if (!all.length) {
          status.className = "status warn";
          status.textContent = "No match";
          hl.textContent = src;
          return;
        }
        hl.innerHTML = highlight(
          src,
          all.map((x) => ({ index: x.index, text: x[0] }))
        );
        status.className = "status ok";
        status.textContent = `${all.length} match${all.length > 1 ? "es" : ""}`;
        matchesBox.innerHTML = matchTable(all, all.length);
      }

      function highlight(src, spans) {
        let html = "";
        let i = 0;
        spans.forEach((s) => {
          if (s.index > i) html += esc(src.slice(i, s.index));
          html += `<mark class="hl">${esc(s.text) || "&nbsp;"}</mark>`;
          i = s.index + s.text.length;
        });
        html += esc(src.slice(i));
        return html;
      }

      function matchTable(all, limit) {
        const rows = all.slice(0, 200).map((m, i) => {
          const groups = m.slice(1).map((g, gi) => `$${gi + 1}=${g === undefined ? "∅" : g}`).join("  ");
          return [String(i + 1), String(m.index), m[0], groups];
        });
        return table(["#", "Index", "Match", "Groups"], rows);
      }

      [pat, flags, text].forEach((el) => el.addEventListener("input", debounce(run, 250)));
      run();
    },
  });

  /* ----------------------------- Timestamp -------------------------- */

  tool({
    id: "timestamp",
    name: "Timestamp Converter",
    icon: "⏱",
    category: "Time",
    blurb: "Convert Unix timestamps to local/UTC dates and back, with live clock.",
    keywords: "unix timestamp epoch time date convert iso utc now",
    view: () => `
      <div class="stat-grid" style="margin-bottom:1rem">
        <div class="stat"><b id="t-now">—</b><span>Unix seconds</span></div>
        <div class="stat"><b id="t-ms">—</b><span>Unix millis</span></div>
        <div class="stat"><b id="t-utc" style="font-size:.85rem">—</b><span>UTC now</span></div>
      </div>
      <div class="grid-2">
        <div>
          <label class="lbl" for="t-epoch">Timestamp → Date</label>
          <input type="text" id="t-epoch" placeholder="1767225600 or 1767225600000" spellcheck="false">
          <div class="field-row" style="margin-top:.6rem">
            <button class="btn primary" id="t-run" type="button">Convert</button>
            <button class="btn ghost" id="t-nowbtn" type="button">Use now</button>
          </div>
          <div id="t-result" style="margin-top:.6rem"></div>
        </div>
        <div>
          <label class="lbl" for="t-date">Date → Timestamp</label>
          <input type="text" id="t-date" placeholder="2026-12-02T10:30:00+05:30" spellcheck="false">
          <div class="field-row" style="margin-top:.6rem">
            <button class="btn primary" id="t-run2" type="button">Convert</button>
          </div>
          <div id="t-result2" style="margin-top:.6rem"></div>
        </div>
      </div>
      <p class="hint">Values under 10<sup>11</sup> are treated as seconds, larger values as milliseconds.</p>
    `,
    init(root) {
      function tick() {
        const now = Date.now();
        $("#t-now", root).textContent = String(Math.floor(now / 1000));
        $("#t-ms", root).textContent = String(now);
        $("#t-utc", root).textContent = new Date(now).toISOString().replace("T", " ").slice(0, 19);
      }
      tick();
      const id = setInterval(tick, 1000);
      window.addEventListener("hashchange", () => clearInterval(id), { once: true });

      function convertEpoch() {
        const raw = $("#t-epoch", root).value.trim();
        const n = Number(raw);
        const box = $("#t-result", root);
        if (!raw || !Number.isFinite(n)) {
          box.innerHTML = `<div class="status err">Enter a valid number.</div>`;
          return;
        }
        const ms = Math.abs(n) < 1e11 ? n * 1000 : n;
        const d = new Date(ms);
        if (isNaN(d.getTime())) {
          box.innerHTML = `<div class="status err">Out of range.</div>`;
          return;
        }
        box.innerHTML = table(["Format", "Value"], [
          ["ISO 8601 (UTC)", d.toISOString()],
          ["Local", d.toLocaleString()],
          ["Date only", d.toLocaleDateString()],
          ["Time only", d.toLocaleTimeString()],
          ["Relative", relative(d.getTime())],
        ]);
      }

      function convertDate() {
        const raw = $("#t-date", root).value.trim();
        const box = $("#t-result2", root);
        const d = new Date(raw);
        if (!raw || isNaN(d.getTime())) {
          box.innerHTML = `<div class="status err">Enter a parseable date, e.g. <code>2026-12-02 10:30</code>.</div>`;
          return;
        }
        box.innerHTML = table(["Format", "Value"], [
          ["Unix seconds", String(Math.floor(d.getTime() / 1000))],
          ["Unix millis", String(d.getTime())],
          ["ISO 8601 (UTC)", d.toISOString()],
        ]);
      }

      function relative(ms) {
        const diff = Math.round((ms - Date.now()) / 1000);
        const abs = Math.abs(diff);
        const units = [
          [31536000, "year"],
          [2592000, "month"],
          [86400, "day"],
          [3600, "hour"],
          [60, "minute"],
          [1, "second"],
        ];
        for (const [sec, name] of units) {
          if (abs >= sec) {
            const v = Math.floor(abs / sec);
            return diff > 0 ? `in ${v} ${name}${v > 1 ? "s" : ""}` : `${v} ${name}${v > 1 ? "s" : ""} ago`;
          }
        }
        return "now";
      }

      $("#t-run", root).onclick = convertEpoch;
      $("#t-run2", root).onclick = convertDate;
      $("#t-nowbtn", root).onclick = () => {
        $("#t-epoch", root).value = String(Math.floor(Date.now() / 1000));
        convertEpoch();
      };
      $("#t-epoch", root).value = String(Math.floor(Date.now() / 1000));
      convertEpoch();
    },
  });

  /* ------------------------------- Color ---------------------------- */

  tool({
    id: "color",
    name: "Color Converter",
    icon: "◐",
    category: "Design",
    blurb: "Convert HEX, RGB and HSL, check contrast and copy shades.",
    keywords: "color hex rgb hsl convert contrast palette design",
    view: () => `
      <div class="field-row">
        <input type="color" id="c-pick" value="#6ee7ff" style="width:64px;height:44px;padding:0;border-radius:10px;background:none;border:1px solid var(--border);cursor:pointer">
        <input type="text" id="c-hex" value="#6ee7ff" class="grow" spellcheck="false" aria-label="Hex color">
        <button class="btn primary" id="c-run" type="button">Convert</button>
      </div>
      <div class="swatch-row">
        <div class="swatch" id="c-swatch" style="background:#6ee7ff"></div>
        <div id="c-values" style="flex:1"></div>
      </div>
      <div id="c-shades" style="margin-top:1rem"></div>
      <div class="status" id="c-status"></div>
    `,
    init(root) {
      const hexIn = $("#c-hex", root);
      const pick = $("#c-pick", root);
      const status = $("#c-status", root);

      function parseHex(s) {
        s = s.trim().replace(/^#/, "");
        if (/^[0-9a-f]{3}$/i.test(s)) s = s.split("").map((c) => c + c).join("");
        if (!/^[0-9a-f]{6}$/i.test(s)) return null;
        return { r: parseInt(s.slice(0, 2), 16), g: parseInt(s.slice(2, 4), 16), b: parseInt(s.slice(4, 6), 16) };
      }

      function rgbToHsl({ r, g, b }) {
        r /= 255; g /= 255; b /= 255;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        let h = 0;
        let s = 0;
        const l = (max + min) / 2;
        if (max !== min) {
          const d = max - min;
          s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
          if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
          else if (max === g) h = (b - r) / d + 2;
          else h = (r - g) / d + 4;
          h /= 6;
        }
        return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
      }

      const lum = ({ r, g, b }) => {
        const f = (v) => {
          v /= 255;
          return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };

      function contrast(a, b) {
        const l1 = lum(a);
        const l2 = lum(b);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      }

      const hex = ({ r, g, b }) =>
        "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");

      function run() {
        const rgb = parseHex(hexIn.value);
        if (!rgb) {
          status.className = "status err";
          status.textContent = "Use a 3 or 6 digit hex value, e.g. #6ee7ff.";
          return;
        }
        const h = hex(rgb);
        pick.value = h;
        $("#c-swatch", root).style.background = h;
        const hsl = rgbToHsl(rgb);
        const cw = contrast(rgb, { r: 255, g: 255, b: 255 });
        const cb = contrast(rgb, { r: 0, g: 0, b: 0 });
        $("#c-values", root).innerHTML = table(["Format", "Value", "Copy"], [
          ["HEX", h.toUpperCase(), `<button class="btn small ghost" data-copy="${h}">Copy</button>`],
          ["RGB", `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`, `<button class="btn small ghost" data-copy="rgb(${rgb.r}, ${rgb.g}, ${rgb.b})">Copy</button>`],
          ["HSL", `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`, `<button class="btn small ghost" data-copy="hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)">Copy</button>`],
          ["Contrast vs white", cw.toFixed(2) + ":1 " + (cw >= 4.5 ? "✓ AA" : "✗"), ""],
          ["Contrast vs black", cb.toFixed(2) + ":1 " + (cb >= 4.5 ? "✓ AA" : "✗"), ""],
        ]);
        $$("[data-copy]", root).forEach((b) => (b.onclick = () => copyText(b.dataset.copy)));

        const shades = [];
        for (let i = 1; i <= 9; i++) {
          const l = i * 10;
          shades.push([`${hsl.h} ${hsl.s}% ${l}%`]);
        }
        $("#c-shades", root).innerHTML =
          `<label class="lbl">Lightness scale</label><div style="display:flex;gap:.3rem;flex-wrap:wrap">` +
          shades
            .map(([v], i) => {
              const hslStr = `hsl(${v})`;
              return `<button class="chip" style="background:${hslStr};color:${i < 5 ? "#08111c" : "#f8fbff"};border-color:transparent;min-width:52px;padding:.5rem .2rem" data-copy="${hslStr}">${(i + 1) * 10}%</button>`;
            })
            .join("") +
          `</div>`;
        $$("[data-copy]", $("#c-shades", root)).forEach((b) => (b.onclick = () => copyText(b.dataset.copy)));
        status.className = "status ok";
        status.textContent = "Converted locally";
      }

      pick.oninput = () => {
        hexIn.value = pick.value;
        run();
      };
      $("#c-run", root).onclick = run;
      hexIn.addEventListener("input", debounce(run, 250));
      run();
    },
  });

  /* ------------------------------- Diff ----------------------------- */

  tool({
    id: "diff",
    name: "Text Diff Checker",
    icon: "±",
    category: "Text",
    blurb: "Compare two texts line by line and see additions and removals.",
    keywords: "diff compare text difference patch changes merge",
    view: () => `
      <div class="field-row">
        <button class="btn primary" id="d-run" type="button">Compare</button>
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0"><input type="checkbox" id="d-ignorecase"> Ignore case</label>
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0"><input type="checkbox" id="d-ignorews"> Ignore whitespace</label>
        <span style="flex:1"></span>
        <button class="btn ghost" id="d-copy" type="button">Copy diff</button>
      </div>
      <div class="grid-2">
        <div>
          <label class="lbl" for="d-a">Original</label>
          <textarea id="d-a" spellcheck="false" placeholder="Line one&#10;Line two"></textarea>
        </div>
        <div>
          <label class="lbl" for="d-b">Changed</label>
          <textarea id="d-b" spellcheck="false" placeholder="Line one&#10;Line 2"></textarea>
        </div>
      </div>
      <div class="status" id="d-status"></div>
      <div class="out" id="d-out" style="white-space:normal"></div>
      <p class="hint">Line-based comparison with a longest-common-subsequence diff. Limited to 600 lines per side.</p>
    `,
    init(root) {
      const a = $("#d-a", root);
      const b = $("#d-b", root);
      const out = $("#d-out", root);
      const status = $("#d-status", root);
      let last = "";

      const norm = (s) => {
        if ($("#d-ignorecase", root).checked) s = s.toLowerCase();
        if ($("#d-ignorews", root).checked) s = s.replace(/\s+/g, " ").trim();
        return s;
      };

      function diffLines(A, B) {
        const n = A.length;
        const m = B.length;
        if (n > 600 || m > 600) return null;
        const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
        for (let i = n - 1; i >= 0; i--) {
          for (let j = m - 1; j >= 0; j--) {
            dp[i][j] = norm(A[i]) === norm(B[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
          }
        }
        const rows = [];
        let i = 0;
        let j = 0;
        while (i < n && j < m) {
          if (norm(A[i]) === norm(B[j])) {
            rows.push(["same", A[i]]);
            i++; j++;
          } else if (dp[i + 1][j] >= dp[i][j + 1]) {
            rows.push(["del", A[i]]);
            i++;
          } else {
            rows.push(["add", B[j]]);
            j++;
          }
        }
        while (i < n) rows.push(["del", A[i++]]);
        while (j < m) rows.push(["add", B[j++]]);
        return rows;
      }

      function run() {
        const A = a.value.split(/\r?\n/);
        const B = b.value.split(/\r?\n/);
        const rows = diffLines(A, B);
        if (!rows) {
          out.innerHTML = `<div class="status err" style="margin:0">Too many lines — keep each side under 600.</div>`;
          return;
        }
        let adds = 0;
        let dels = 0;
        out.innerHTML = rows
          .map(([type, text]) => {
            if (type === "add") adds++;
            if (type === "del") dels++;
            const sign = type === "add" ? "+" : type === "del" ? "−" : " ";
            const cls = type === "add" ? "diff-add" : type === "del" ? "diff-del" : "diff-same";
            return `<div class="diff-line ${cls}">${esc(sign + " " + text) || "&nbsp;"}</div>`;
          })
          .join("");
        last = rows
          .map(([t, text]) => (t === "add" ? "+ " : t === "del" ? "- " : "  ") + text)
          .join("\n");
        status.className = "status ok";
        status.textContent = `${adds} addition${adds === 1 ? "" : "s"}, ${dels} removal${dels === 1 ? "" : "s"}`;
      }

      $("#d-run", root).onclick = run;
      bindCopy($("#d-copy", root), () => last);
      [a, b].forEach((el) => el.addEventListener("input", debounce(run, 400)));
    },
  });

  /* ------------------------------- Case ----------------------------- */

  tool({
    id: "case",
    name: "Case Converter",
    icon: "Aa",
    category: "Text",
    blurb: "Switch text between camelCase, snake_case, kebab-case, Title Case and more.",
    keywords: "case convert camel pascal snake kebab title sentence upper lower",
    view: () => `
      <label class="lbl" for="k-in">Input</label>
      <textarea id="k-in" spellcheck="false" placeholder="Hello world example text"></textarea>
      <div class="chips" id="k-chips"></div>
      <label class="lbl">Output</label>
      ${outBox("k-out")}
      <div class="field-row" style="margin-top:.6rem">
        <button class="btn ghost" id="k-copy" type="button">Copy</button>
      </div>
      <div class="status" id="k-status"></div>
    `,
    init(root) {
      const input = $("#k-in", root);
      const out = $("#k-out", root);

      const words = (s) =>
        s
          .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
          .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
          .split(/[^A-Za-z0-9]+/)
          .filter(Boolean);

      const MODES = {
        UPPER: (s) => s.toUpperCase(),
        lower: (s) => s.toLowerCase(),
        Title: (s) => s.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase()),
        Sentence: (s) => s.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, (c) => c.toUpperCase()),
        camel: (s) => words(s).map((w, i) => (i ? cap(w) : w.toLowerCase())).join(""),
        Pascal: (s) => words(s).map(cap).join(""),
        snake: (s) => words(s).map((w) => w.toLowerCase()).join("_"),
        kebab: (s) => words(s).map((w) => w.toLowerCase()).join("-"),
        CONSTANT: (s) => words(s).map((w) => w.toUpperCase()).join("_"),
        dot: (s) => words(s).map((w) => w.toLowerCase()).join("."),
        "Train-Case": (s) => words(s).map(cap).join("-"),
      };
      const cap = (w) => w[0].toUpperCase() + w.slice(1).toLowerCase();

      let mode = "Title";
      $("#k-chips", root).innerHTML = Object.keys(MODES)
        .map((k) => `<button class="chip" data-mode="${k}">${k}</button>`)
        .join("");

      function run() {
        out.textContent = MODES[mode](input.value);
      }

      $$("[data-mode]", root).forEach((b) => {
        b.onclick = () => {
          mode = b.dataset.mode;
          $$("[data-mode]", root).forEach((x) => (x.style.borderColor = x === b ? "var(--accent)" : ""));
          run();
          toast(mode);
        };
      });
      $("#k-copy", root).onclick = () => copyText(out.textContent);
      input.addEventListener("input", debounce(run, 150));
      $$("[data-mode]", root).forEach((x) => (x.style.borderColor = x.dataset.mode === mode ? "var(--accent)" : ""));
      run();
    },
  });

  /* ------------------------------- Slug ----------------------------- */

  tool({
    id: "slug",
    name: "Slug Generator",
    icon: "/",
    category: "Text",
    blurb: "Turn titles into clean, URL-safe slugs with your separator.",
    keywords: "slug url seo permalink title clean ascii",
    view: () => `
      <label class="lbl" for="s-in">Title</label>
      <textarea id="s-in" rows="3" spellcheck="false" placeholder="10 Tips for Better Code Reviews!"></textarea>
      <div class="field-row" style="margin-top:.6rem">
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">
          Separator
          <select id="s-sep" style="width:auto;padding:.32rem .5rem">
            <option value="-">hyphen (-)</option>
            <option value="_">underscore (_)</option>
          </select>
        </label>
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0"><input type="checkbox" id="s-lower" checked> lowercase</label>
        <span style="flex:1"></span>
        <button class="btn ghost" id="s-copy" type="button">Copy</button>
      </div>
      ${outBox("s-out")}
      <div class="status" id="s-status"></div>
      <p class="hint">Accents are normalised (é → e). Non-Latin scripts are preserved where possible.</p>
    `,
    init(root) {
      const input = $("#s-in", root);
      const out = $("#s-out", root);
      const status = $("#s-status", root);

      function run() {
        const sep = $("#s-sep", root).value;
        let s = input.value
          .normalize("NFKD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/['’]/g, "")
          .replace(/[^\p{L}\p{N}]+/gu, sep);
        s = s.replace(new RegExp("\\" + sep + "{2,}", "g"), sep).replace(new RegExp("^\\" + sep + "|\\" + sep + "$", "g"), "");
        if ($("#s-lower", root).checked) s = s.toLowerCase();
        out.textContent = s;
        status.className = "status ok";
        status.textContent = s.length + " characters";
      }

      input.addEventListener("input", debounce(run, 150));
      $("#s-sep", root).onchange = run;
      $("#s-lower", root).onchange = run;
      $("#s-copy", root).onclick = () => copyText(out.textContent);
      run();
    },
  });

  /* ------------------------------- Lorem ---------------------------- */

  tool({
    id: "lorem",
    name: "Lorem Ipsum Generator",
    icon: "¶",
    category: "Generators",
    blurb: "Placeholder paragraphs, sentences or words for mockups.",
    keywords: "lorem ipsum placeholder dummy text generator paragraphs",
    view: () => `
      <div class="field-row">
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">
          Type
          <select id="l-type" style="width:auto;padding:.32rem .5rem">
            <option value="paragraphs">Paragraphs</option>
            <option value="sentences">Sentences</option>
            <option value="words">Words</option>
          </select>
        </label>
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">
          Count
          <input type="number" id="l-count" value="3" min="1" max="50" style="width:80px">
        </label>
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0"><input type="checkbox" id="l-classic" checked> Start with “Lorem ipsum…”</label>
        <button class="btn primary" id="l-run" type="button">Generate</button>
        <span style="flex:1"></span>
        <button class="btn ghost" id="l-copy" type="button">Copy</button>
      </div>
      ${outBox("l-out")}
      <div class="status" id="l-status"></div>
    `,
    init(root) {
      const WORDS = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum".split(" ");
      const out = $("#l-out", root);
      const status = $("#l-status", root);
      const rnd = (n) => {
        const a = new Uint32Array(1);
        crypto.getRandomValues(a);
        return a[0] % n;
      };
      const sentence = () => {
        const len = 8 + rnd(12);
        const w = Array.from({ length: len }, () => WORDS[rnd(WORDS.length)]);
        return w[0][0].toUpperCase() + w[0].slice(1) + " " + w.slice(1).join(" ") + ".";
      };

      function run() {
        const type = $("#l-type", root).value;
        const n = Math.max(1, Math.min(50, Number($("#l-count", root).value) || 1));
        let text = "";
        if (type === "words") {
          text = Array.from({ length: n }, () => WORDS[rnd(WORDS.length)]).join(" ");
        } else if (type === "sentences") {
          text = Array.from({ length: n }, sentence).join(" ");
        } else {
          text = Array.from({ length: n }, () => Array.from({ length: 3 + rnd(3) }, sentence).join(" ")).join("\n\n");
        }
        if ($("#l-classic", root).checked) {
          const starter = "Lorem ipsum dolor sit amet, consectetur adipiscing elit.";
          if (type === "words") text = "lorem ipsum " + text;
          else text = starter + " " + text.replace(/^Lorem ipsum dolor sit amet, consectetur adipiscing elit\.\s*/, "");
        }
        out.textContent = text;
        status.className = "status ok";
        status.textContent = `${text.split(/\s+/).filter(Boolean).length} words`;
      }

      $("#l-run", root).onclick = run;
      $("#l-copy", root).onclick = () => copyText(out.textContent);
      run();
    },
  });

  /* ----------------------------- Text stats ------------------------- */

  tool({
    id: "textstats",
    name: "Text Statistics",
    icon: "∑",
    category: "Text",
    blurb: "Characters, words, sentences, reading time and top word frequency.",
    keywords: "word count character count text stats reading time frequency",
    view: () => `
      <label class="lbl" for="x-in">Text</label>
      <textarea id="x-in" class="code" spellcheck="false" placeholder="Paste an essay, article or README…"></textarea>
      <div class="stat-grid" id="x-stats" style="margin-top:.9rem"></div>
      <div id="x-top" style="margin-top:.9rem"></div>
    `,
    init(root) {
      const input = $("#x-in", root);

      function run() {
        const s = input.value;
        const chars = [...s].length;
        const noSpace = [...s.replace(/\s/g, "")].length;
        const words = s.trim() ? s.trim().split(/\s+/).length : 0;
        const lines = s ? s.split(/\r?\n/).length : 0;
        const sentences = (s.match(/[^.!?]+[.!?]+/g) || []).length || (s.trim() ? 1 : 0);
        const paragraphs = s.trim() ? s.trim().split(/\n\s*\n/).length : 0;
        const minutes = Math.max(0, Math.ceil(words / 220));
        const unique = new Set(s.toLowerCase().match(/[\p{L}\p{N}']+/gu) || []).size;

        const stats = [
          ["Characters", chars],
          ["No spaces", noSpace],
          ["Words", words],
          ["Unique words", unique],
          ["Lines", lines],
          ["Sentences", sentences],
          ["Paragraphs", paragraphs],
          ["Reading time", minutes + " min"],
        ];
        $("#x-stats", root).innerHTML = stats
          .map(([k, v]) => `<div class="stat"><b>${v}</b><span>${k}</span></div>`)
          .join("");

        const freq = new Map();
        (s.toLowerCase().match(/[\p{L}\p{N}']{2,}/gu) || []).forEach((w) => freq.set(w, (freq.get(w) || 0) + 1));
        const top = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
        $("#x-top", root).innerHTML = top.length
          ? `<label class="lbl">Most frequent words</label>` +
            table(["Word", "Count"], top.map(([w, c]) => [w, String(c)]))
          : "";
      }

      input.addEventListener("input", debounce(run, 200));
      run();
    },
  });

  /* ----------------------------- Entities --------------------------- */

  tool({
    id: "entities",
    name: "HTML Entity Encoder",
    icon: "&amp;",
    category: "Encoding",
    blurb: "Escape HTML special characters or decode named and numeric entities.",
    keywords: "html entity encode decode escape amp lt gt quotes xss",
    view: () => `
      <div class="field-row">
        <button class="btn primary" id="e-enc" type="button">Encode</button>
        <button class="btn" id="e-dec" type="button">Decode</button>
        <button class="btn" id="e-all" type="button">Encode all non-ASCII</button>
        <span style="flex:1"></span>
        <button class="btn ghost" id="e-copy" type="button">Copy output</button>
      </div>
      <div class="grid-2">
        <div>
          <label class="lbl" for="e-in">Input</label>
          <textarea id="e-in" spellcheck="false" placeholder="<div class=&quot;card&quot;>Tom &amp; Jerry</div>"></textarea>
        </div>
        <div>
          <label class="lbl" for="e-out">Output</label>
          <textarea id="e-out" spellcheck="false" readonly></textarea>
        </div>
      </div>
      <div class="status" id="e-status"></div>
    `,
    init(root) {
      const input = $("#e-in", root);
      const out = $("#e-out", root);
      const status = $("#e-status", root);

      function run(fn, label) {
        out.value = fn(input.value);
        status.className = "status ok";
        status.textContent = label;
      }

      $("#e-enc", root).onclick = () => run(esc, "HTML special characters escaped");
      $("#e-dec", root).onclick = () => {
        const ta = document.createElement("textarea");
        ta.innerHTML = input.value;
        out.value = ta.value;
        status.className = "status ok";
        status.textContent = "Entities decoded";
      };
      $("#e-all", root).onclick = () =>
        run(
          (s) =>
            s.replace(/[\s\S]/g, (ch) => {
              const code = ch.codePointAt(0);
              return code > 127 ? `&#${code};` : esc(ch);
            }),
          "Every non-ASCII character encoded"
        );
      $("#e-copy", root).onclick = () => copyText(out.value);
    },
  });

  /* ----------------------------- CSV ↔ JSON ------------------------- */

  tool({
    id: "csvjson",
    name: "CSV ↔ JSON",
    icon: "⇄",
    category: "Data",
    blurb: "Convert CSV to JSON and back, with quoted fields and custom delimiters.",
    keywords: "csv json convert parse table delimiter export import",
    view: () => `
      <div class="field-row">
        <button class="btn primary" id="q-c2j" type="button">CSV → JSON</button>
        <button class="btn" id="q-j2c" type="button">JSON → CSV</button>
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">
          Delimiter
          <select id="q-delim" style="width:auto;padding:.32rem .5rem">
            <option value=",">comma</option>
            <option value=";">semicolon</option>
            <option value="\t">tab</option>
          </select>
        </label>
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0"><input type="checkbox" id="q-header" checked> first row is header</label>
        <span style="flex:1"></span>
        <button class="btn ghost" id="q-copy" type="button">Copy output</button>
        <button class="btn ghost" id="q-dl" type="button">Download</button>
      </div>
      <div class="grid-2">
        <div>
          <label class="lbl" for="q-in">Input</label>
          <textarea id="q-in" class="code" spellcheck="false" placeholder="name,role&#10;Ada,Engineer&#10;Grace,Admiral"></textarea>
        </div>
        <div>
          <label class="lbl" for="q-out">Output</label>
          <textarea id="q-out" class="code" spellcheck="false" readonly></textarea>
        </div>
      </div>
      <div class="status" id="q-status"></div>
      <p class="hint">Handles quoted fields containing delimiters and escaped double quotes.</p>
    `,
    init(root) {
      const input = $("#q-in", root);
      const out = $("#q-out", root);
      const status = $("#q-status", root);
      let lastType = "json";

      function parseCSV(text, delim) {
        const rows = [];
        let row = [];
        let field = "";
        let quoted = false;
        for (let i = 0; i < text.length; i++) {
          const c = text[i];
          if (quoted) {
            if (c === '"') {
              if (text[i + 1] === '"') {
                field += '"';
                i++;
              } else quoted = false;
            } else field += c;
          } else if (c === '"') {
            quoted = true;
          } else if (c === delim) {
            row.push(field);
            field = "";
          } else if (c === "\n" || c === "\r") {
            if (c === "\r" && text[i + 1] === "\n") i++;
            row.push(field);
            field = "";
            if (row.length > 1 || row[0] !== "") rows.push(row);
            row = [];
          } else field += c;
        }
        if (field !== "" || row.length) {
          row.push(field);
          if (row.length > 1 || row[0] !== "") rows.push(row);
        }
        return rows;
      }

      function toJSON() {
        const delim = $("#q-delim", root).value === "\\t" ? "\t" : $("#q-delim", root).value;
        const rows = parseCSV(input.value, delim);
        if (!rows.length) return toast("Nothing to convert");
        let data;
        if ($("#q-header", root).checked) {
          const headers = rows[0];
          data = rows.slice(1).map((r) => {
            const o = {};
            headers.forEach((h, i) => (o[h || "column" + (i + 1)] = r[i] ?? ""));
            return o;
          });
        } else {
          data = rows;
        }
        out.value = JSON.stringify(data, null, 2);
        lastType = "json";
        status.className = "status ok";
        status.textContent = `${data.length} row${data.length === 1 ? "" : "s"} converted`;
      }

      function escCSV(v, delim) {
        const s = v === null || v === undefined ? "" : String(v);
        return /["\n\r]/.test(s) || s.includes(delim) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }

      function toCSV() {
        let data;
        try {
          data = JSON.parse(input.value);
        } catch (e) {
          status.className = "status err";
          status.textContent = "Invalid JSON — " + e.message;
          return;
        }
        if (!Array.isArray(data)) {
          status.className = "status err";
          status.textContent = "JSON must be an array of objects (or arrays).";
          return;
        }
        const delim = $("#q-delim", root).value === "\\t" ? "\t" : $("#q-delim", root).value;
        let rows = [];
        if (data.length && !Array.isArray(data[0]) && typeof data[0] === "object") {
          const keys = [...new Set(data.flatMap((o) => Object.keys(o || {})))];
          rows.push(keys);
          data.forEach((o) => rows.push(keys.map((k) => o?.[k] ?? "")));
        } else if (data.length && Array.isArray(data[0])) {
          rows = data;
        } else {
          status.className = "status err";
          status.textContent = "Expected objects or arrays inside the JSON array.";
          return;
        }
        out.value = rows.map((r) => r.map((v) => escCSV(v, delim)).join(delim)).join("\r\n");
        lastType = "csv";
        status.className = "status ok";
        status.textContent = `${rows.length} row${rows.length === 1 ? "" : "s"} written`;
      }

      $("#q-c2j", root).onclick = toJSON;
      $("#q-j2c", root).onclick = toCSV;
      $("#q-copy", root).onclick = () => copyText(out.value);
      $("#q-dl", root).onclick = () =>
        out.value && download(lastType === "json" ? "data.json" : "data.csv", out.value, lastType === "json" ? "application/json" : "text/csv");
      input.addEventListener("input", debounce(() => {
        if (input.value.trim().startsWith("[") || input.value.trim().startsWith("{")) toCSV();
        else if (input.value.trim()) toJSON();
      }, 500));
    },
  });

  /* ----------------------------- URL parser ------------------------- */

  tool({
    id: "urlparse",
    name: "URL Parser",
    icon: "⌁",
    category: "Web",
    blurb: "Break a URL into protocol, host, path, query parameters and hash.",
    keywords: "url parse query params components host pathname origin",
    view: () => `
      <div class="field-row">
        <input type="text" id="v-in" class="grow" placeholder="https://example.com/path?q=hello&page=2#section" spellcheck="false">
        <button class="btn primary" id="v-run" type="button">Parse</button>
        <button class="btn ghost" id="v-clear" type="button">Clear</button>
      </div>
      <div class="status" id="v-status"></div>
      <div id="v-parts" style="margin-top:.7rem"></div>
      <div id="v-query" style="margin-top:.9rem"></div>
    `,
    init(root) {
      const input = $("#v-in", root);
      const status = $("#v-status", root);

      function run() {
        let u;
        try {
          u = new URL(input.value.trim());
        } catch {
          status.className = "status err";
          status.textContent = "Enter a valid absolute URL including the scheme (https://).";
          $("#v-parts", root).innerHTML = "";
          $("#v-query", root).innerHTML = "";
          return;
        }
        status.className = "status ok";
        status.textContent = "Parsed successfully";
        const rows = [
          ["Protocol", u.protocol],
          ["Origin", u.origin],
          ["Host", u.host],
          ["Hostname", u.hostname],
          ["Port", u.port || "(default)"],
          ["Pathname", u.pathname],
          ["Search", u.search || "(none)"],
          ["Hash", u.hash || "(none)"],
          ["Username", u.username || "(none)"],
        ];
        $("#v-parts", root).innerHTML = table(["Part", "Value"], rows);
        const params = [...u.searchParams.entries()];
        $("#v-query", root).innerHTML = params.length
          ? `<label class="lbl">Query parameters</label>` +
            table(["Key", "Value"], params.map(([k, v]) => [k, v]))
          : "";
      }

      $("#v-run", root).onclick = run;
      $("#v-clear", root).onclick = () => {
        input.value = "";
        run();
      };
      input.addEventListener("input", debounce(run, 300));
    },
  });

  /* ------------------------------- HMAC ----------------------------- */

  tool({
    id: "hmac",
    name: "HMAC Generator",
    icon: "⚿",
    category: "Crypto",
    blurb: "Sign a message with a secret key using HMAC-SHA-1/256/384/512.",
    keywords: "hmac sign signature sha256 webhook secret verify",
    view: () => `
      <div class="grid-2">
        <div>
          <label class="lbl" for="m-msg">Message</label>
          <textarea id="m-msg" spellcheck="false" placeholder="Request body or payload…"></textarea>
        </div>
        <div>
          <label class="lbl" for="m-key">Secret key</label>
          <textarea id="m-key" spellcheck="false" placeholder="shared secret"></textarea>
        </div>
      </div>
      <div class="field-row" style="margin-top:.7rem">
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">
          Algorithm
          <select id="m-alg" style="width:auto;padding:.32rem .5rem">
            <option>SHA-256</option>
            <option>SHA-1</option>
            <option>SHA-384</option>
            <option>SHA-512</option>
          </select>
        </label>
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">
          Output
          <select id="m-fmt" style="width:auto;padding:.32rem .5rem">
            <option value="hex">hex</option>
            <option value="b64">base64</option>
          </select>
        </label>
        <span style="flex:1"></span>
        <button class="btn ghost" id="m-copy" type="button">Copy</button>
      </div>
      ${outBox("m-out")}
      <div class="status" id="m-status"></div>
      <p class="hint">Useful for verifying webhook signatures. Compare results in constant time on your server.</p>
    `,
    init(root) {
      const msg = $("#m-msg", root);
      const key = $("#m-key", root);
      const out = $("#m-out", root);
      const status = $("#m-status", root);

      async function run() {
        if (!msg.value && !key.value) {
          out.textContent = "";
          status.textContent = "";
          return;
        }
        try {
          const alg = $("#m-alg", root).value;
          const k = await crypto.subtle.importKey("raw", enc.encode(key.value), { name: "HMAC", hash: alg }, false, ["sign"]);
          const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg.value));
          out.textContent = $("#m-fmt", root).value === "b64" ? bytesToB64(sig) : bytesToHex(sig);
          status.className = "status ok";
          status.textContent = `HMAC-${alg.replace("SHA-", "")} computed`;
        } catch {
          status.className = "status err";
          status.textContent = "HMAC failed in this browser context.";
        }
      }

      [msg, key].forEach((el) => el.addEventListener("input", debounce(run, 300)));
      $("#m-alg", root).onchange = run;
      $("#m-fmt", root).onchange = run;
      $("#m-copy", root).onclick = () => copyText(out.textContent);
    },
  });

  /* ------------------------------- Base ----------------------------- */

  tool({
    id: "base",
    name: "Number Base Converter",
    icon: "10",
    category: "Data",
    blurb: "Convert integers between binary, octal, decimal, hex, base36 and custom bases.",
    keywords: "number base convert binary octal decimal hex base36 bigint",
    view: () => `
      <div class="field-row">
        <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">
          Input base
          <select id="n-in" style="width:auto;padding:.32rem .5rem">
            <option value="10">10 · decimal</option>
            <option value="2">2 · binary</option>
            <option value="8">8 · octal</option>
            <option value="16">16 · hex</option>
            <option value="36">36 · base36</option>
          </select>
        </label>
        <input type="text" id="n-val" class="grow" value="255" spellcheck="false" aria-label="Number">
        <button class="btn primary" id="n-run" type="button">Convert</button>
      </div>
      <div class="chips">
        <button class="chip" data-base="2">binary</button>
        <button class="chip" data-base="8">octal</button>
        <button class="chip" data-base="10">decimal</button>
        <button class="chip" data-base="16">hex</button>
        <button class="chip" data-base="36">base36</button>
      </div>
      <div id="n-out" style="margin-top:.9rem"></div>
      <div class="status" id="n-status"></div>
      <p class="hint">Uses <code>BigInt</code>, so very large integers keep full precision. Negative values are supported.</p>
    `,
    init(root) {
      const val = $("#n-val", root);
      const status = $("#n-status", root);

      function convert(forceBase) {
        if (forceBase) $("#n-in", root).value = String(forceBase);
        const base = Number($("#n-in", root).value);
        const raw = val.value.trim().replace(/_/g, "").replace(/^0x/i, "");
        if (!raw) {
          status.textContent = "";
          $("#n-out", root).innerHTML = "";
          return;
        }
        let n;
        try {
          const neg = raw.startsWith("-");
          const digits = neg ? raw.slice(1) : raw;
          if (!digits) throw new Error("empty");
          const digitVal = (ch) => {
            const code = ch.toLowerCase().charCodeAt(0);
            if (code >= 48 && code <= 57) return code - 48;
            if (code >= 97 && code <= 122) return code - 87;
            return -1;
          };
          let acc = 0n;
          const b = BigInt(base);
          for (const ch of digits) {
            const d = digitVal(ch);
            if (d < 0 || d >= base) throw new Error(`Digit “${ch}” is not valid in base ${base}.`);
            acc = acc * b + BigInt(d);
          }
          n = neg ? -acc : acc;
        } catch (e) {
          status.className = "status err";
          status.textContent = e.message;
          return;
        }
        const targets = [2, 8, 10, 16, 36];
        const rows = targets.map((b) => [String(b), n.toString(b).toUpperCase()]);
        $("#n-out", root).innerHTML = table(["Base", "Value"], rows);
        status.className = "status ok";
        status.textContent = "Converted with BigInt precision";
      }

      $$("[data-base]", root).forEach((c) => (c.onclick = () => convert(Number(c.dataset.base))));
      $("#n-run", root).onclick = () => convert();
      $("#n-in", root).onchange = () => convert();
      val.addEventListener("input", debounce(() => convert(), 300));
      convert();
    },
  });

  /* ------------------------------- Random --------------------------- */

  tool({
    id: "random",
    name: "Random Generator",
    icon: "⚄",
    category: "Generators",
    blurb: "Cryptographically random strings, integers and picks from a list.",
    keywords: "random string number integer pick list dice secure",
    view: () => `
      <div class="chips" id="z-modes">
        <button class="chip" data-mode="string" style="border-color:var(--accent)">Random string</button>
        <button class="chip" data-mode="int">Random integer</button>
        <button class="chip" data-mode="pick">Pick from list</button>
      </div>
      <div id="z-form" style="margin-top:.8rem"></div>
      <div class="field-row" style="margin-top:.6rem">
        <button class="btn primary" id="z-run" type="button">Generate</button>
        <span style="flex:1"></span>
        <button class="btn ghost" id="z-copy" type="button">Copy</button>
      </div>
      ${outBox("z-out")}
      <div class="status" id="z-status"></div>
    `,
    init(root) {
      const out = $("#z-out", root);
      const status = $("#z-status", root);
      const form = $("#z-form", root);
      let mode = "string";

      const rndInt = (maxExclusive) => {
        const max = Math.floor(4294967296 / maxExclusive) * maxExclusive;
        let x = crypto.getRandomValues(new Uint32Array(1))[0];
        while (x >= max) x = crypto.getRandomValues(new Uint32Array(1))[0];
        return x % maxExclusive;
      };

      function renderForm() {
        if (mode === "string") {
          form.innerHTML = `
            <div class="field-row">
              <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">Length
                <input type="number" id="z-len" value="16" min="1" max="256" style="width:80px">
              </label>
              <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0"><input type="checkbox" id="z-up" checked> A-Z</label>
              <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0"><input type="checkbox" id="z-low" checked> a-z</label>
              <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0"><input type="checkbox" id="z-num" checked> 0-9</label>
              <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0"><input type="checkbox" id="z-sym"> !@#$</label>
            </div>`;
        } else if (mode === "int") {
          form.innerHTML = `
            <div class="field-row">
              <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">Min
                <input type="number" id="z-min" value="1" style="width:110px">
              </label>
              <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">Max
                <input type="number" id="z-max" value="100" style="width:110px">
              </label>
              <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">How many
                <input type="number" id="z-count" value="1" min="1" max="100" style="width:90px">
              </label>
            </div>`;
        } else {
          form.innerHTML = `
            <label class="lbl" for="z-list">One item per line</label>
            <textarea id="z-list" rows="6" spellcheck="false" placeholder="Ada&#10;Grace&#10;Linus"></textarea>
            <div class="field-row" style="margin-top:.5rem">
              <label class="hint" style="display:flex;gap:.4rem;align-items:center;margin:0">How many
                <input type="number" id="z-count2" value="1" min="1" max="100" style="width:90px">
              </label>
            </div>`;
        }
      }

      function run() {
        if (mode === "string") {
          let pool = "";
          if ($("#z-up", root).checked) pool += "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
          if ($("#z-low", root).checked) pool += "abcdefghijklmnopqrstuvwxyz";
          if ($("#z-num", root).checked) pool += "0123456789";
          if ($("#z-sym", root).checked) pool += "!@#$%^&*()-_=+";
          if (!pool) {
            status.className = "status err";
            status.textContent = "Select at least one character set.";
            return;
          }
          const len = Math.max(1, Math.min(256, Number($("#z-len", root).value) || 16));
          out.textContent = Array.from({ length: len }, () => pool[rndInt(pool.length)]).join("");
        } else if (mode === "int") {
          const min = Math.ceil(Number($("#z-min", root).value) || 0);
          const max = Math.floor(Number($("#z-max", root).value) || 0);
          const count = Math.max(1, Math.min(100, Number($("#z-count", root).value) || 1));
          if (max < min) {
            status.className = "status err";
            status.textContent = "Max must be greater than or equal to min.";
            return;
          }
          out.textContent = Array.from({ length: count }, () => min + rndInt(max - min + 1)).join("\n");
        } else {
          const items = ($("#z-list", root).value || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          if (!items.length) {
            status.className = "status err";
            status.textContent = "Add at least one item.";
            return;
          }
          const count = Math.max(1, Math.min(100, Number($("#z-count2", root).value) || 1));
          out.textContent = Array.from({ length: count }, () => items[rndInt(items.length)]).join("\n");
        }
        status.className = "status ok";
        status.textContent = "Generated with crypto randomness";
      }

      $$("[data-mode]", root).forEach((b) => {
        b.onclick = () => {
          mode = b.dataset.mode;
          $$("[data-mode]", root).forEach((x) => (x.style.borderColor = x === b ? "var(--accent)" : ""));
          renderForm();
          out.textContent = "";
          status.textContent = "";
        };
      });
      $("#z-run", root).onclick = run;
      $("#z-copy", root).onclick = () => copyText(out.textContent);
      renderForm();
    },
  });

  /* ------------------------------ Markdown -------------------------- */

  tool({
    id: "markdown",
    name: "Markdown Preview",
    icon: "M↓",
    category: "Text",
    blurb: "Write Markdown and see a clean, sanitised preview instantly.",
    keywords: "markdown preview render md readme editor gfm",
    view: () => `
      <div class="field-row">
        <button class="btn primary" id="md-run" type="button">Render</button>
        <span style="flex:1"></span>
        <button class="btn ghost" id="md-copy" type="button">Copy HTML</button>
        <button class="btn ghost" id="md-dl" type="button">Download .md</button>
      </div>
      <div class="grid-2">
        <div>
          <label class="lbl" for="md-in">Markdown</label>
          <textarea id="md-in" class="code" spellcheck="false" placeholder="# Hello&#10;&#10;Some **bold** and *italic* text."></textarea>
        </div>
        <div>
          <label class="lbl">Preview</label>
          <div class="out markdown-body" id="md-out" style="min-height:220px"></div>
        </div>
      </div>
      <div class="status" id="md-status"></div>
      <p class="hint">Supports headings, lists, tables, blockquotes, fenced code, links, bold/italic, strikethrough and horizontal rules. Raw HTML is escaped for safety.</p>
    `,
    init(root) {
      const input = $("#md-in", root);
      const out = $("#md-out", root);
      const status = $("#md-status", root);
      let html = "";

      function inline(s) {
        s = s.replace(/`([^`]+)`/g, (_, c) => `<code>${c}</code>`);
        s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
        s = s.replace(/__([^_]+)__/g, "<strong>$1</strong>");
        s = s.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
        s = s.replace(/(^|[^_])_([^_]+)_/g, "$1<em>$2</em>");
        s = s.replace(/~~([^~]+)~~/g, "<del>$1</del>");
        s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) =>
          /^(https?:|\/|\.)/i.test(src) ? `<img alt="${alt}" src="${src}" loading="lazy">` : alt
        );
        s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, href) => {
          const safe = /^(https?:|mailto:|\/|#|\.)/i.test(href);
          return safe ? `<a href="${href}" rel="noreferrer noopener" target="_blank">${t}</a>` : t;
        });
        return s;
      }

      function render() {
        const src = input.value.replace(/\r\n/g, "\n");
        const blocks = [];
        const lines = src.split("\n");
        let i = 0;
        let htmlParts = [];

        while (i < lines.length) {
          let line = lines[i];

          if (/^```/.test(line)) {
            const lang = line.slice(3).trim();
            const buf = [];
            i++;
            while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
            i++;
            htmlParts.push(`<pre><code${lang ? ` class="language-${esc(lang)}"` : ""}>${esc(buf.join("\n"))}</code></pre>`);
            continue;
          }

          if (/^\s*$/.test(line)) { i++; continue; }

          const h = /^(#{1,6})\s+(.*)$/.exec(line);
          if (h) {
            const level = h[1].length;
            htmlParts.push(`<h${level}>${inline(esc(h[2]))}</h${level}>`);
            i++;
            continue;
          }

          if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
            htmlParts.push("<hr>");
            i++;
            continue;
          }

          if (/^>\s?/.test(line)) {
            const buf = [];
            while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ""));
            htmlParts.push(`<blockquote>${inline(esc(buf.join(" ")))}</blockquote>`);
            continue;
          }

          if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
            const head = line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
            i += 2;
            const body = [];
            while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
              body.push(lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
              i++;
            }
            htmlParts.push(
              `<table><thead><tr>${head.map((c) => `<th>${inline(esc(c))}</th>`).join("")}</tr></thead><tbody>` +
                body.map((r) => `<tr>${r.map((c) => `<td>${inline(esc(c))}</td>`).join("")}</tr>`).join("") +
                `</tbody></table>`
            );
            continue;
          }

          const listMatch = /^(\s*)([-*+]|\d+\.)\s+(.*)$/.exec(line);
          if (listMatch) {
            const ordered = /\d/.test(listMatch[2]);
            const items = [];
            while (i < lines.length) {
              const m = /^(\s*)([-*+]|\d+\.)\s+(.*)$/.exec(lines[i]);
              if (!m) break;
              items.push(`<li>${inline(esc(m[3]))}</li>`);
              i++;
            }
            htmlParts.push(`<${ordered ? "ol" : "ul"}>${items.join("")}</${ordered ? "ol" : "ul"}>`);
            continue;
          }

          const buf = [];
          while (
            i < lines.length &&
            !/^\s*$/.test(lines[i]) &&
            !/^```/.test(lines[i]) &&
            !/^(#{1,6})\s+/.test(lines[i]) &&
            !/^>\s?/.test(lines[i]) &&
            !/^\s*([-*+]|\d+\.)\s+/.test(lines[i])
          ) {
            buf.push(lines[i++]);
          }
          if (buf.length) htmlParts.push(`<p>${inline(esc(buf.join(" ")))}</p>`);
          else i++;
        }

        html = htmlParts.join("\n");
        out.innerHTML = html;
        status.className = "status ok";
        status.textContent = `${src.split(/\s+/).filter(Boolean).length} words · ${html.length} bytes of HTML`;
      }

      $("#md-run", root).onclick = render;
      $("#md-copy", root).onclick = () => copyText(html);
      $("#md-dl", root).onclick = () => download("document.md", input.value, "text/markdown");
      input.addEventListener("input", debounce(render, 350));
      input.value = "# DevToolbox\n\nA **fast**, *private* toolbox.\n\n- 22 tools\n- No uploads\n- Works offline\n\n```js\ntool.run();\n```\n\n> Everything stays in your browser.";
      render();
    },
  });

  /* ------------------------------------------------------------------ */
  /* App shell                                                          */
  /* ------------------------------------------------------------------ */

  const nav = $("#tool-nav");
  const homeGrid = $("#home-tools");
  const homeEmpty = $("#home-empty");
  const homeView = $("#home-view");
  const toolView = $("#tool-view");
  const breadcrumb = $("#breadcrumb");
  const search = $("#tool-search");
  const sidebar = $("#sidebar");
  const scrim = $("#scrim");

  const CATEGORIES = ["Data", "Encoding", "Web", "Crypto", "Text", "Time", "Design", "Generators"];

  function cardHTML(t) {
    return `<a class="tool-card" href="#${t.id}" data-id="${t.id}" data-search="${esc(
      (t.name + " " + t.blurb + " " + t.keywords).toLowerCase()
    )}">
      <span class="tc-ico" aria-hidden="true">${t.icon}</span>
      <span class="tc-name">${esc(t.name)}</span>
      <span class="tc-blurb">${esc(t.blurb)}</span>
      <span class="tc-tag">${esc(t.category)}</span>
    </a>`;
  }

  function buildNav() {
    let html = "";
    CATEGORIES.forEach((cat) => {
      const items = TOOLS.filter((t) => t.category === cat);
      if (!items.length) return;
      html += `<div class="nav-group-label">${cat}</div>`;
      items.forEach((t) => {
        html += `<a class="nav-item" href="#${t.id}" data-id="${t.id}" data-search="${esc(
          (t.name + " " + t.keywords).toLowerCase()
        )}"><span class="nav-ico" aria-hidden="true">${t.icon}</span><span class="nav-name">${esc(t.name)}</span></a>`;
      });
    });
    nav.innerHTML = html;
  }

  function buildHome() {
    homeGrid.innerHTML = TOOLS.map(cardHTML).join("");
    $("#tool-count").textContent = String(TOOLS.length);
    $("#top-pill").textContent = TOOLS.length + " tools";
    search.placeholder = `Search ${TOOLS.length} tools…  /`;
  }

  function closeSidebar() {
    sidebar.classList.remove("open");
    scrim.hidden = true;
    $("#menu-btn").setAttribute("aria-expanded", "false");
  }

  function openSidebar() {
    sidebar.classList.add("open");
    scrim.hidden = false;
    $("#menu-btn").setAttribute("aria-expanded", "true");
  }

  function route() {
    const id = (location.hash || "").replace(/^#\/?/, "").split("?")[0];
    const t = TOOLS.find((x) => x.id === id);
    if (!t) {
      homeView.hidden = false;
      toolView.hidden = true;
      toolView.innerHTML = "";
      breadcrumb.textContent = "Home";
      document.title = "DevToolbox — 22 Free Developer Tools in Your Browser";
    } else {
      homeView.hidden = true;
      toolView.hidden = false;
      breadcrumb.innerHTML = `Tools / <b>${esc(t.name)}</b>`;
      document.title = `${t.name} — DevToolbox`;
      toolView.innerHTML = `
        <div class="tool-head">
          <h1><span aria-hidden="true">${t.icon}</span> ${esc(t.name)}</h1>
          <p>${esc(t.blurb)}</p>
        </div>
        <div class="tool-panel">${t.view()}</div>`;
      if (typeof t.init === "function") {
        try {
          t.init(toolView);
        } catch (e) {
          toolView.insertAdjacentHTML(
            "beforeend",
            `<div class="status err">This tool failed to start: ${esc(e.message)}</div>`
          );
        }
      }
    }
    $$(".nav-item", nav).forEach((a) => {
      if (a.dataset.id === id) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
    closeSidebar();
  }

  function filter(q) {
    q = q.trim().toLowerCase();
    const matches = (el) => !q || (el.dataset.search || "").includes(q);
    $$(".nav-item", nav).forEach((el) => (el.parentElement === nav ? (el.hidden = !matches(el)) : null));
    $$(".nav-group-label", nav).forEach((label) => {
      let next = label.nextElementSibling;
      let any = false;
      while (next && !next.classList.contains("nav-group-label")) {
        if (!next.hidden) any = true;
        next = next.nextElementSibling;
      }
      label.hidden = !any;
    });
    let visible = 0;
    $$(".tool-card", homeGrid).forEach((el) => {
      const ok = matches(el);
      el.hidden = !ok;
      if (ok) visible++;
    });
    homeEmpty.hidden = visible > 0;
  }

  function installListeners() {
    window.addEventListener("hashchange", route);
    search.addEventListener("input", () => {
      filter(search.value);
      if (search.value && location.hash !== "#tools" && homeView.hidden) {
        location.hash = "#tools";
      }
    });
    document.addEventListener("keydown", (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search.focus();
        search.select();
        if (homeView.hidden) location.hash = "#tools";
      } else if (e.key === "/" && !typing) {
        e.preventDefault();
        search.focus();
      } else if (e.key === "Escape") {
        if (document.activeElement === search) search.blur();
        closeSidebar();
      }
    });
    $("#menu-btn").onclick = openSidebar;
    $("#close-nav").onclick = closeSidebar;
    scrim.onclick = closeSidebar;

    const themeBtn = $("#theme-toggle");
    const applyTheme = (theme) => {
      document.documentElement.dataset.theme = theme;
      $("#theme-label").textContent = theme === "light" ? "Light" : "Dark";
      try {
        localStorage.setItem("devtoolbox:theme", theme);
      } catch {}
    };
    themeBtn.onclick = () => {
      applyTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light");
    };
    applyTheme(document.documentElement.dataset.theme || "dark");

    // Delegated copy buttons inside rendered tables
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-copy-val]");
      if (b) copyText(b.dataset.copyVal);
    });
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    if (location.protocol === "file:") return;
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }

  buildNav();
  buildHome();
  installListeners();
  route();
  registerServiceWorker();
})();
