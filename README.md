# Bank Dashboard · DEMO (EN)

Static demo of the CIB cockpit · FX Edition. All data is fictitious.

## Deploy on GitHub Pages

1. Create a new GitHub repository (it can be **public** or **private**).
   - Note: GitHub Pages on **private** repos requires a GitHub Pro / Team / Enterprise plan.
2. Upload **all** files from this folder to the repo root:
   - `index.html`
   - `app.js`
   - `data.js`
   - `infoDefinitions.js`
   - `.nojekyll`
   - `README.md`
3. Go to **Settings → Pages**.
4. Under *Source* select:
   - Branch: `main` (or your default)
   - Folder: `/ (root)`
5. Save. After ~1 minute the site will be live at:
   `https://<your-username>.github.io/<repo-name>/`

## Files

| File | Description |
| --- | --- |
| `index.html` | Dashboard entry point |
| `app.js` | UI logic, KPIs, charts, chat agent |
| `data.js` | Demo dataset (3 RMs, fictitious FX clients) |
| `infoDefinitions.js` | Contents for the info modals |
| `.nojekyll` | Disables GitHub Pages Jekyll processing |

## Run locally

Open a terminal in this folder and run:

```bash
py -m http.server 8765
```

Then open `http://localhost:8765/`.

> Note: opening `index.html` by double-clicking **will not work** because the
> browser blocks `.js` files loaded over `file://`. You need a local HTTP server.
