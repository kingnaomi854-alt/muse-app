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

Uploaded images are converted to data URLs and saved in the browser's localStorage under `muse-style-archive-v1`. Demo entries are marked internally with `demo: true`; to remove all current data, open the browser console and run:

```js
localStorage.removeItem('muse-style-archive-v1'); location.reload();
```

A future backend can replace the `save()` function and initial state loading without changing the UI views.

## Publish a public website with GitHub Pages

The site can run as static files on GitHub Pages, so you do not need to keep `npm start` or a Node server running on your computer. The included Pages workflow publishes the frontend and `assets/` folder only; it does not publish `backup/`, `.env`, or the Node server.

1. Create a **public** repository on GitHub. Review the files you plan to publish; anything committed to a public repository can be viewed and downloaded.
2. Use GitHub Desktop to add this existing project folder as a local repository, choose the new GitHub repository as its remote, then commit and push the files to the `main` branch.
3. In the repository on GitHub, open **Settings → Pages** and set the build and deployment source to **GitHub Actions**.
4. Wait for the **Deploy to GitHub Pages** workflow to finish. Your site will be at `https://YOUR-USERNAME.github.io/REPOSITORY-NAME/`.

The archive data and uploaded photos are saved in each visitor's own browser, not shared between visitors or synced to your computer. GitHub Pages does not run the optional Gemini server; outfit suggestions and chat use the local wardrobe fallback there. Gemini-powered features require the Node server and a private API key.

To make your current archive the public starting content for the website, open your original Muse archive, open the navigation drawer, and choose **Export archive for website**. Confirm the warning, then replace `published-archive.js` in your GitHub Desktop repository with the downloaded file, commit, and push. This publishes item details and photos for anyone to view. The public archive is a starting snapshot: edits visitors make are saved only in their own browsers. Export and push a new snapshot when you want to update the shared version.

## Gemini Outfit Lab

The Outfit Lab uses a server-side Gemini integration when available and falls back to local wardrobe responses if Gemini is unavailable. The browser never receives the API key.

1. Install Node.js 18 or newer.
2. Run `npm install` in this folder.
3. Put your key in the root `.env` file as `GEMINI_API_KEY=your_key_here`. Never put it in a browser file or localStorage.
4. Run `npm start`.
5. Open `http://localhost:3000/#outfit-lab`.

Gemini use is confirmed by the `Gemini styling mode · free tier` label above generated outfits and the `muse is styling with Gemini...` loading message. The server configuration can also be checked at `http://localhost:3000/api/muse/status`; it reports only `configured` and the model name, never the key. Add interests and an optional budget in Outfit Lab settings to personalise suggestions. If the key is missing, the server reports `missing-key` and chat displays a retryable connection message. The default model is `gemini-3.6-flash`; set `GEMINI_MODEL` in `.env` to use another available model.

The server endpoints are `POST /api/muse/outfits` and `POST /api/muse/chat`. Outfit generation defaults to three looks and can be set from one to three in Outfit settings. For chat questions about current item prices or availability, Gemini uses Google Search grounding and displays source links; search grounding may incur per-search-query charges under Google's Gemini API pricing. The Gemini SDK boundary lives in `services/aiService.js`; `server.js` owns the HTTP layer and `.env` loading.
