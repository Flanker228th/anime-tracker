# 228th Anime Tracker

Track the anime you've watched, rate every season, score shows for fan service, romance, comedy, dark fantasy, car culture and more, and rank your shows by any of them, and follow news for the shows on your lists. Everyone gets their own account and private list.

Static site for GitHub Pages, with sign-in and storage from [Supabase](https://supabase.com) (free tier).

## Setup

1. **Supabase project.** Create a project at supabase.com. Open **SQL Editor → New query**, paste all of `supabase/schema.sql`, and click **Run**. This creates the `shows` table and locks each row to its owner.
2. **Auth URLs.** In **Authentication → URL Configuration**, set **Site URL** to your GitHub Pages address (for example `https://flanker228th.github.io/anime-tracker/`) and add the same address under **Redirect URLs**. Confirmation and password-reset emails link back here.
3. **Keys.** Copy the **Project URL** and **anon public** key from **Project Settings → API** into `config.js`. Both are safe to publish. Never commit the `service_role` key.
4. **GitHub Pages.** In the repo, open **Settings → Pages**, pick **Deploy from a branch**, branch `main`, folder `/ (root)`.

While `config.js` is empty the site runs in preview mode and saves to the browser only.

## Files

- `index.html`: built from the 228th main site page (same styles, intro, emblem, creed, nav and effects) by `tools/build-from-228th.py`. Re-run it after changing the main site: `python3 tools/build-from-228th.py <path to 228th index.html> index.html`
- `tracker.css`, `app.js`: the tracker itself
- `config.js`: Supabase URL and anon key
- `news.json`: the shared news feed. Each item is `{date, title, body, link, shows: [titles], general}`. The News tab tags each item by which of the signed-in person's lists its shows are on.
- `supabase/schema.sql`: database setup
- `supabase/caught-up.sql`: run once on a database made before the On standby list (stored as `caughtup`) existed

## Import format

**Import list** also takes spreadsheets: Excel (.xlsx/.xls), CSV, an .ods file, or a Google Sheets link shared as "Anyone with the link". It needs a Title column; List, Dub, Release status, Platform, Season 1/2/…, the category scores (Fan service, Romance, …) and Notes are optional, and tabs named Watched / On standby / Watching / Want to watch / Recommended set the list. Spreadsheets are read in the browser with SheetJS (xlsx 0.18.5 from jsdelivr, loaded only when needed). There's a **Download a template** link in the import panel.

It also accepts plain titles (one per line) or a JSON array of shows:

```json
[{"title": "Frieren: Beyond Journey's End", "list": "watched", "dub": "yes", "status": "announced",
  "platform": "Crunchyroll", "scores": {"fanservice": 0, "romance": 2, "comedy": 4, "action": 6},
  "seasons": [{"name": "Season 1", "rating": 10}], "reason": "", "notes": ""}]
```

`list` is `watched`, `caughtup`, `watching`, `want` or `rec`. `dub` is `yes`, `partial`, `no` or `unknown`. `status` is `completed`, `ongoing`, `announced` or `nonews`.
