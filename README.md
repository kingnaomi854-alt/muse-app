# muse / personal style archive

A dependency-free first version of a personal wishlist, digital wardrobe, and inspiration board. It runs by opening `index.html` directly, so it does not need a server or build step.

## Structure

- `redesign.js` - gallery navigation, drawer categories, tags, filters, lightbox, and wishlist-to-wardrobe actions
- `v3-form.js` - V3-compatible add/edit forms with primary categories, subcategories, and tag chips
- `aiService.js` - provider-neutral local outfit generation and archive-aware chat fallback
- `outfit-lab.js` - Naomi's Muse route, settings, generation UI, and assistant chat
- `outfit-lab.css` - Outfit Lab styles layered onto the existing archive aesthetic

## Customising

Edit `styles.css` first for colours, typography, spacing, and layout. The colour variables are at the top of the file. Edit the `categories`, `inspCategories`, and `demo` objects in `app.js` to change the taxonomy or starter content.

Uploaded images are saved in IndexedDB and archive records are cached in localStorage under `muse-style-archive-v1`. When Supabase sync is configured, the signed-in owner's archive and uploaded photos are saved to their private Supabase project as well. Demo entries are marked internally with `demo: true`; to remove this browser's local cache, open the browser console and run:

```js
localStorage.removeItem('muse-style-archive-v1'); location.reload();
```

The signed-in cloud archive is authoritative; localStorage is used as a browser cache and IndexedDB temporarily holds newly uploaded images before they sync.

## Publish a public website with GitHub Pages

The site can run as static files on GitHub Pages, so you do not need to keep `npm start` or a Node server running on your computer. The included Pages workflow publishes the frontend and `assets/` folder only; it does not publish `backup/`, `.env`, or the Node server.

1. Create a **public** repository on GitHub. Review the files you plan to publish; anything committed to a public repository can be viewed and downloaded.
2. Use GitHub Desktop to add this existing project folder as a local repository, choose the new GitHub repository as its remote, then commit and push the files to the `main` branch.
3. In the repository on GitHub, open **Settings → Pages** and set the build and deployment source to **GitHub Actions**.
4. Wait for the **Deploy to GitHub Pages** workflow to finish. Your site will be at `https://YOUR-USERNAME.github.io/REPOSITORY-NAME/`.

With Supabase configured, the archive requires owner sign-in and syncs across devices. The Supabase publishable key is intended for browser use; access depends on the row-level security and private Storage policies, never on a secret key. GitHub Pages does not run the optional Gemini server; outfit suggestions and chat use the local wardrobe fallback there. Gemini-powered features require the Node server and a private API key.

The existing `published-archive.js` snapshot is used only to seed the private cloud archive when its row is first created. Do not export or push new archive snapshots: those files are public.

The former decorative landing-page passcode was not security and has been replaced by Supabase sign-in. The existing `published-archive.js` snapshot is still public until it is removed after the first successful cloud migration; old public repository history may also retain earlier copies.

## Owner-only Supabase sync

The static site uses Supabase Auth, the `public.muse_archive` row protected by row-level security, and a private `muse-images` Storage bucket. Edit the included `supabase-config.js`, setting `url` to the Supabase Project URL and `publishableKey` to the Publishable key. Never put a database password, secret key, or service-role key in the website.

On the first successful sign-in, if no cloud archive row exists, the app copies the current published archive snapshot into the owner's row and uploads embedded photos to the private bucket. Later sign-ins load the cloud copy, and edits sync from either device. Confirm that the archive and photos appear after the first login. Then remove `published-archive.js` from the GitHub Pages workflow and the `index.html` script list, and delete the current copy from the repository's main branch so future deployments no longer publish the old snapshot. Its earlier public commits cannot be made private by deleting the current file.

## Gemini Outfit Lab

The Outfit Lab uses a server-side Gemini integration when available and falls back to local wardrobe responses if Gemini is unavailable. The browser never receives the API key.

1. Install Node.js 18 or newer.
2. Run `npm install` in this folder.
3. Put your key in the root `.env` file as `GEMINI_API_KEY=your_key_here`. Never put it in a browser file or localStorage.
4. Run `npm start`.
5. Open `http://localhost:3000/#outfit-lab`.

Gemini use is confirmed by the `Gemini styling mode · free tier` label above generated outfits and the `muse is styling with Gemini...` loading message. The server configuration can also be checked at `http://localhost:3000/api/muse/status`; it reports only `configured` and the model name, never the key. Add interests and an optional budget in Outfit Lab settings to personalise suggestions. If the key is missing, the server reports `missing-key` and chat displays a retryable connection message. The default model is `gemini-3.6-flash`; set `GEMINI_MODEL` in `.env` to use another available model.

The server endpoints are `POST /api/muse/outfits` and `POST /api/muse/chat`. Outfit generation defaults to three looks and can be set from one to three in Outfit settings. For chat questions about current item prices or availability, Gemini uses Google Search grounding and displays source links; search grounding may incur per-search-query charges under Google's Gemini API pricing. The Gemini SDK boundary lives in `services/aiService.js`; `server.js` owns the HTTP layer and `.env` loading.
