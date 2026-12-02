# Contributing to DevToolbox

Thanks for helping! DevToolbox stays deliberately small and dependency-free.

## Ground rules

- **No runtime dependencies.** Plain HTML, CSS and JavaScript only.
- **No backend, no analytics, no third-party requests.** Every tool must run in the browser tab.
- **No data collection.** Do not add anything that sends user input over the network.
- Keep the UI accessible: labels, focus states, keyboard support.

## Adding a tool

1. Fork the repo and create a branch.
2. Add a `tool({ ... })` object in `app.js`. See `README.md` for the shape.
3. Pick an existing `category` so the sidebar groups it automatically.
4. Test in Chrome/Firefox/Safari, including the mobile layout.
5. Run:

   ```bash
   node --check app.js
   node --check sw.js
   ```

6. Open a pull request describing the tool and why it is useful.

## Reporting bugs

Please include the browser, operating system, exact steps, and a minimal sample input. Never paste real secrets or tokens — redact them first.

## Code style

- Two-space indentation.
- Semicolons and double quotes.
- Small functions, no globals leaking outside the IIFE.
- Escape user input before inserting it into the DOM.

## License

By contributing you agree that your work is released under the [MIT License](LICENSE).
