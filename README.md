# My art sketchbook

A personal web app for keeping track of the art you look at. Entries and photos stay on your phone; photos are copied to Google Photos albums.

## 1. Put it on GitHub
1. Unzip the download on a computer.
2. On github.com create a new repository named `sketchbook`. On a free plan it must be **Public** for Pages. Only the app's code is public, never your entries or photos.
3. Choose **uploading an existing file**, drag in everything inside the unzipped `sketchbook` folder (including the `vendor`, `fonts` and `icons` folders), then **Commit changes**.
4. Settings > Pages > Source: **Deploy from a branch**, branch `main`, folder `/ (root)`, Save.
5. After a few minutes it is live at `https://YOUR-USERNAME.github.io/sketchbook/`.

## 2. Add it to your iPhone
Open the address in Safari, tap Share, then **Add to Home Screen**. Always use that icon: it keeps its own storage, separate from Safari. Open it once with signal so it can save itself for offline use.

## 3. Connect Google Photos (once)
Google renames these menus from time to time.
1. Go to console.cloud.google.com and create a project.
2. APIs & Services > Library: enable **Photos Library API**.
3. Google Auth Platform: set up the app, user type **External**, leave it in **Testing**, and add your own Google address as a **test user**.
4. Clients > Create client > **Web application**.
   - Authorized JavaScript origin: `https://YOUR-USERNAME.github.io`
   - Authorized redirect URI: `https://YOUR-USERNAME.github.io/sketchbook/` (keep the final slash)
5. Copy the client ID. In the app: **Google Photos settings**, paste it, **Save and sign in**. Google will warn that the app is unverified; that is expected for your own test app.

Sign-in lasts about an hour. When it lapses, saved works wait and the app shows a **Sign in to Google and upload** button.

## Good to know
- Photos you take from inside the app may not appear in your camera roll. Until they upload, the copy in the app is the only one.
- Your lists and notes live only on this phone. Google Photos holds the photos and captions, but the app cannot rebuild itself from them. Deleting the app or its website data erases them.
- Deleting a work, or replacing its photo, does not remove anything from Google Photos.
- Card reading is English only and makes mistakes. Check what it fills in.
- Google sign-in uses its simplest browser method, which Google now calls legacy. If Google retires it, sign-in will need updating.
- After changing any file, change `sketchbook-v1` in `sw.js` to `v2` (and so on), then open the app twice to pick up the change.
