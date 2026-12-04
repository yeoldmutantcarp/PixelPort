# PixelPort Arcade + Community

PixelPort is a static HTML5 arcade published from the GitHub Pages workflow. The community feature uses **Supabase** for email/password accounts, game metadata, and HTML file storage.

> GitHub Pages serves static files only. Supabase is the hosted backend for accounts and uploads. The repository does not contain a private server key.

## What's included

- `index.html` — the PixelPort arcade and the community section
- `community.js` / `community.css` — account, upload, gallery and sandboxed game-player features
- `supabase-config.js` — the public Supabase project URL and anon/publishable key (fill in your project values)
- `supabase-setup.sql` — creates the tables, Row Level Security policies and upload bucket
- `.github/workflows/pages.yml` — deploys the repository to GitHub Pages on every push to `main`

## 1. Create the Supabase backend

1. Create a project at [Supabase](https://supabase.com/).
2. Open **SQL Editor** in that project.
3. Open `supabase-setup.sql` from this repository, copy the entire file, paste it into the SQL Editor and run it.
4. Open **Project Settings → API**. Copy the **Project URL** and the **anon/public key** (or the newer publishable key).
5. Edit `supabase-config.js` and replace the two placeholder values:

```js
window.PIXELPORT_SUPABASE_CONFIG = {
  url: "https://YOUR-PROJECT.supabase.co",
  anonKey: "YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY"
};
```

The anon/publishable key is designed for browser use. **Never place the `service_role` key or any secret key in this file, in GitHub, or in frontend JavaScript.** Row Level Security is enabled by the SQL script.

## 2. Set Supabase Auth URLs

In Supabase, open **Authentication → URL Configuration**:

- Set **Site URL** to your published GitHub Pages address, for example `https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/`.
- Add that same address to **Redirect URLs**. If Supabase requires a wildcard for nested return paths, add `https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/**` too.
- Email confirmation is controlled by your Supabase Auth settings. When confirmation is enabled, a new player must click the confirmation link in their email before signing in.

For local testing, you can also add `http://localhost:8000/**` to Redirect URLs.

## 3. Publish with GitHub Pages

1. Create a new GitHub repository (or use the repository you want for PixelPort).
2. Upload **all files and folders** from this project. Keep `index.html`, `community.js`, `community.css`, `supabase-config.js`, and `supabase-setup.sql` together at the repository root. Keep the `.github/workflows/pages.yml` workflow in its folder.
3. Commit the files to the `main` branch.
4. The included GitHub Actions workflow attempts to enable Pages automatically. If GitHub blocks automatic enablement, open **Settings → Pages** and choose **GitHub Actions** as the build/deployment source.
5. Open the **Actions** tab. The “Deploy PixelPort to GitHub Pages” workflow should run. When it succeeds, GitHub displays the site URL.
6. Add that exact published URL to Supabase Auth's Site URL and Redirect URLs.

Every new push to `main` will publish an updated version.

## 4. How the community works

- Visitors can browse published community games without signing in.
- Players can create an account with a display name, email and password, then sign in.
- Signed-in players can upload `.html` games up to **2 MB** with a title, description and category.
- Uploaded games become public in the gallery as soon as the upload and database record both succeed.
- Players can delete their own uploads. Other players can report a game; review reports in the `community_game_reports` table in the Supabase dashboard.
- Public HTML is untrusted user content. PixelPort runs it inside a sandboxed iframe with scripts enabled but without same-origin access, forms, popups or top-level navigation. The game cannot read the PixelPort page's DOM or its Supabase login session.

The uploaded HTML files are public by design. Do not upload private data, passwords, keys, or personal information.

## 5. Test locally

From this folder, run a local static server (for example, `python -m http.server 8000`) and open `http://localhost:8000`. Do not open `index.html` as a `file://` URL because browser module imports and authentication redirects work more reliably from a local web server. Add the localhost URL to Supabase Auth Redirect URLs when testing sign-up.

## Troubleshooting

- **“Community backend is not connected”** — check that `supabase-config.js` has the correct Project URL and anon/publishable key; ensure the file is at the repository root and was committed.
- **Sign-up works but sign-in does not** — confirm the email if email confirmation is enabled; check the Supabase Auth URL configuration.
- **Upload fails with a policy error** — run `supabase-setup.sql` in the correct project and make sure the signed-in account is active. Do not disable Row Level Security to work around this.
- **Game appears in the list but does not load** — verify it is a real `.html` file under 2 MB and check the browser console. Some uploaded games may depend on third-party scripts or APIs that their own code must load correctly.

## Notes

This project provides a client-side integration and Supabase schema. Supabase project creation, key configuration, GitHub repository creation, and enabling Pages are account-owner steps; they are not performed automatically by uploading this ZIP.