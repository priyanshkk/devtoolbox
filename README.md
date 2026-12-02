<div align="center">

<img src="favicon.svg" width="84" height="84" alt="DevToolbox logo">

# DevToolbox

**22 fast, private developer tools that run entirely in your browser.**

JSON formatter · JWT decoder · Base64 · regex tester · hash & HMAC · UUID · password generator · CSV ↔ JSON · diff checker · URL parser · timestamp converter · color converter · markdown preview · and more.

[![Live Demo](https://img.shields.io/badge/live_demo-priyanshkk.github.io%2Fdevtoolbox-6ee7ff?style=for-the-badge)](https://priyanshkk.github.io/devtoolbox/)
[![License: MIT](https://img.shields.io/badge/license-MIT-a78bfa?style=for-the-badge)](LICENSE)
[![No dependencies](https://img.shields.io/badge/dependencies-0-34d399?style=for-the-badge)](package.json)
[![Works offline](https://img.shields.io/badge/offline-PWA-fbbf24?style=for-the-badge)](sw.js)

</div>

---

## Why DevToolbox?

Most online developer tools upload your data to a server, show ads, or ask you to sign up. DevToolbox is a single static site with **zero dependencies, zero analytics, and zero network calls for the data you paste**. Everything runs in the browser tab.

- **Private by design** — no backend, no uploads, no tracking
- **Works offline** — installable PWA with a service worker cache
- **Fast** — plain HTML, CSS and JavaScript; no framework, no build step
- **Searchable** — <kbd>Ctrl</kbd> + <kbd>K</kbd> jumps to any tool
- **Free forever** — MIT licensed

## Tools

| Tool | What it does |
| --- | --- |
| **JSON Formatter** | Format, minify, sort keys and validate JSON with line/column errors |
| **JWT Decoder** | Read JWT headers, payload claims and expiry (no signature verification) |
| **Base64 Encode / Decode** | UTF-8 safe Base64 with optional URL-safe alphabet |
| **URL Encoder / Decoder** | Percent-encode a component or a whole URL |
| **Hash Generator** | SHA-1, SHA-256, SHA-384, SHA-512 in hex or Base64 |
| **UUID Generator** | Bulk cryptographically random UUID v4 values |
| **Password Generator** | Strong random passwords with entropy estimate |
| **Regex Tester** | Live match highlighting, flags and capture groups |
| **Timestamp Converter** | Unix seconds/millis ↔ local and UTC dates, live clock |
| **Color Converter** | HEX, RGB, HSL, contrast ratios and a lightness scale |
| **Text Diff Checker** | Line-based LCS diff of two texts |
| **Case Converter** | camelCase, PascalCase, snake_case, kebab-case, CONSTANT_CASE and more |
| **Slug Generator** | Clean URL slugs with accent normalisation |
| **Lorem Ipsum Generator** | Paragraphs, sentences or words for mockups |
| **Text Statistics** | Characters, words, sentences, reading time and word frequency |
| **HTML Entity Encoder** | Escape or decode named and numeric HTML entities |
| **CSV ↔ JSON** | Convert both ways with quoted fields and custom delimiters |
| **URL Parser** | Break a URL into protocol, host, path, query and hash |
| **HMAC Generator** | Sign a message with HMAC-SHA-1/256/384/512 |
| **Number Base Converter** | Binary, octal, decimal, hex and base36 with BigInt precision |
| **Random Generator** | Random strings, integers, or picks from a list |
| **Markdown Preview** | Sanitised live Markdown rendering |

## Screenshot

![DevToolbox home page](docs/screenshot.jpg)

## Run locally

No build step, no package manager. Because the app uses a service worker, serve it over HTTP rather than opening `file://`.

```bash
git clone https://github.com/priyanshkk/devtoolbox.git
cd devtoolbox
python -m http.server 8080
# open http://localhost:8080
```

Or with Node:

```bash
npx serve .
```

## Deploy your own copy

The repository ships with a GitHub Actions workflow that publishes the site to GitHub Pages on every push to `main`.

1. Fork this repository.
2. Go to **Settings → Pages → Build and deployment** and choose **GitHub Actions**.
3. Push to `main`. The workflow deploys automatically.

The site is fully static, so any host works: Cloudflare Pages, Netlify, Vercel, S3, or a USB stick.

## Add a tool

Tools are small objects in `app.js`:

```js
tool({
  id: "my-tool",
  name: "My Tool",
  icon: "★",
  category: "Text",          // Data | Encoding | Web | Crypto | Text | Time | Design | Generators
  blurb: "One line shown in the grid.",
  keywords: "search terms for the command palette",
  view: () => `<textarea id="my-in"></textarea>`,
  init(root) {
    const input = root.querySelector("#my-in");
    input.addEventListener("input", () => console.log(input.value));
  },
});
```

That is the whole contract. The sidebar, home grid, search, routing and deep links are generated automatically.

## Project structure

```
devtoolbox/
├── index.html              # App shell, SEO metadata and structured data
├── styles.css              # Theme, layout and components
├── app.js                  # 22 tools + router (no dependencies)
├── favicon.svg             # Vector logo
├── icon-192.png            # PWA icons
├── icon-512.png
├── manifest.webmanifest    # Installable app metadata
├── sw.js                   # Offline service worker
├── robots.txt
├── sitemap.xml
└── .github/workflows/      # Pages deploy + CI checks
```

## Privacy

- No cookies, no analytics, no third-party scripts.
- No data leaves the page. The only network requests are for the static files themselves.
- Hash, HMAC, UUID, password and random tools use the browser's `crypto` APIs.
- Markdown preview escapes raw HTML before rendering.

## Browser support

Chrome, Edge, Firefox and Safari (last two versions). The app gracefully falls back when `crypto.subtle` is unavailable on insecure origins, so use `https://` or `localhost` for the crypto tools.

## Contributing

Issues and pull requests are welcome. Please keep the project dependency-free and client-side only.

1. Fork and create a branch: `git checkout -b feat/my-tool`
2. Add the tool to `app.js`.
3. Run `node --check app.js` and test in a browser.
4. Open a pull request.

## License

[MIT](LICENSE) © [Priyanshu Kumar](https://github.com/priyanshkk)

---

<div align="center">

If DevToolbox saves you a tab, a sign-up, or an upload — **star the repo**. It helps other developers find it.

</div>
