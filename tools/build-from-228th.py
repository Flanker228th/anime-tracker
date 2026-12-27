"""Builds the anime tracker's index.html from the 228th main site's page, keeping its look,
intro, emblem, creed, globe, camo dissolve, nav, menu, footer and tap effects."""
import re, sys
SRC = sys.argv[1]; OUT = sys.argv[2]
s = open(SRC).read()

def between(a, b, start=0):
    i = s.index(a, start); j = s.index(b, i)
    return s[i:j]

style = re.search(r'<style[^>]*>.*?</style>', s, re.S).group(0)
scripts = [m for m in re.finditer(r'<script([^>]*)>(.*?)</script>', s, re.S)]
def script_with(marker):
    for m in scripts:
        if marker in m.group(2): return m.group(2)
    raise SystemExit('missing script: ' + marker)

# ---------- intro ----------
intro_html = between('<div id="intro"', '<script>', s.index('<body'))
intro_js = script_with('Opening animation')
for a, b in [
    ("'228TH // BLACK SKULLS CORPS'", "'228TH // ANIME TRACKER'"),
    ("'OPENING SECURE CHANNEL...'", "'SYNCING WATCH LOG...'"),
    ("'CLEARANCE GRANTED'", "'ACCESS GRANTED'"),
    ("'<span>228th</span> Black Skulls Corps'", "'<span>228th</span> Anime Tracker'"),
    ("'228TH BLACK SKULLS CORPS'", "'228TH ANIME TRACKER'"),
]:
    assert a in intro_js, a
    intro_js = intro_js.replace(a, b)
intro_html = intro_html.replace('Est. 28 Feb 2010 <b>//</b> Community first', 'Off duty <b>//</b> Watch log')
# the main site reloads stale copies itself; this page has no version check
intro_js = intro_js.replace("sessionStorage.getItem('228th-vreload')", "null")

# ---------- nav ----------
nav = between('<header class="nav">', '<main id="top">')
nav = re.sub(r'aria-label="228th Black Skulls Corps home"', 'aria-label="228th Anime Tracker home"', nav)
nav = nav.replace('<span class="brand-name"><i class="bn">228th <span>Black Skulls Corps</span></i></span>',
                  '<span class="brand-name"><i class="bn">228th <span>Anime Tracker</span></i></span>')
nav = re.sub(r'<nav class="links" aria-label="Main">.*?</nav>', '''<nav class="links" aria-label="Main">
      <a href="#tracker" data-go="watched">Watched</a>
      <a href="#tracker" data-go="watching">Watching</a>
      <a href="#tracker" data-go="want">Want to watch</a>
      <a href="#tracker" data-go="rec">Recommended</a>
      <a href="#tracker" data-go="news">News</a>
      <a href="https://228thblackskulls.github.io/">228th Main</a>
    </nav>''', nav, flags=re.S)
nav = re.sub(r'<span class="nav-ctas">.*?</span>\s*\n', '<span class="nav-ctas"><button class="btn ghost acct-btn" type="button" id="signOutNav" hidden>Sign out</button><a class="btn" href="#tracker" id="navCta" data-wipe="The Watch Log">Open my log</a></span>\n', nav, flags=re.S)
nav = re.sub(r'<nav class="mnav-list" aria-label="Mobile">.*?</nav>', '''<nav class="mnav-list" aria-label="Mobile">
      <a href="#creed">The code</a><a href="#tracker" data-go="watched">Watched</a><a href="#tracker" data-go="caughtup">On standby</a><a href="#tracker" data-go="watching">Watching</a><a href="#tracker" data-go="want">Want to watch</a><a href="#tracker" data-go="rec">Recommended</a><a href="#tracker" data-go="news">News</a>
    </nav>''', nav, flags=re.S)
nav = re.sub(r'<div class="mnav-sub">.*?</div>', '''<div class="mnav-sub">
      <p class="label">228th</p>
      <a href="https://228thblackskulls.github.io/">228th main site</a>
      <a href="https://discord.gg/2bXwURsNsE" target="_blank" rel="noopener">VRChat Discord</a>
    </div>''', nav, flags=re.S)

# ---------- emblem (kept as is, new captions) ----------
emblem = between('<section class="emblem-pin"', '<section class="words-pin"')
emblem = emblem.replace('<span class="cap-a">Forming up</span>', '<span class="cap-a">Loading roster</span>')
emblem = emblem.replace('<span class="cap-b"><b>All accounted for</b></span>', '<span class="cap-b"><b>Watch log ready</b></span>')
emblem = emblem.replace('aria-label="228th Black Skulls Corps emblem"', 'aria-label="228th emblem"')

# ---------- footer ----------
footer = between('<footer>', '</footer>') + '</footer>'
footer = re.sub(r'<div class="cols">.*?</div>\s*<div class="bigword"', '''<div class="cols">
      <div><a class="brand" href="#top">228TH ANIME TRACKER</a><p class="motto">Every season gets a verdict.</p></div>
      <div><span class="label">Your log</span><ul><li><a href="#creed">The code</a></li><li><a href="#tracker" data-go="watched">Watched</a></li><li><a href="#tracker" data-go="caughtup">On standby</a></li><li><a href="#tracker" data-go="watching">Watching</a></li></ul></div>
      <div><span class="label">Intel</span><ul><li><a href="#tracker" data-go="want">Want to watch</a></li><li><a href="#tracker" data-go="rec">Recommended</a></li><li><a href="#tracker" data-go="news">News</a></li></ul></div>
      <div><span class="label">228th</span><ul><li><a href="https://228thblackskulls.github.io/">Main site</a></li><li><a href="https://discord.gg/2bXwURsNsE" target="_blank" rel="noopener">Discord</a></li></ul></div>
      <div class="foot-art"><img src="images/roster/twilek-kneel-cut.webp" alt="" width="580" height="1000" loading="lazy"></div>
    </div>
    <div class="bigword"''', footer, flags=re.S)
footer = footer.replace('<span class="bw-out">Black Skulls</span><span class="bw-fill">Black Skulls</span>',
                        '<span class="bw-out">Anime Log</span><span class="bw-fill">Anime Log</span>')
footer = re.sub(r'<div class="legal label">.*?</div>', '<div class="legal label"><span>© 2026 228th Black Skulls Corps</span><span>Fan project. Series names belong to their owners.</span></div>', footer, flags=re.S)

# ---------- scripts kept from the main site ----------
big = script_with('Scroll motion: skipped')
motion = big[big.index('  // Scroll motion: skipped'):]
motion = '(function(){\n  function pad(n){return (n<10?"0":"")+n;}\n' + motion
# drop the history "growth" pin, which this page doesn't have
motion = re.sub(r"    var pin=document.getElementById\('growth'\).*?var cur=-1, queued=false;", "    var queued=false;", motion, flags=re.S)
motion = re.sub(r"      var pr=pin.getBoundingClientRect\(\).*?\n      }\n    }\n    function req", "    }\n    function req", motion, flags=re.S)
assert 'growth' not in motion and 'pin-n' not in motion, 'growth pin still referenced'
# pop-up test (2026-12-01): pinups pop in beside the emblem instead of the long scroll build.
# To go back to the scroll build, set EMBLEM_POPUP = False and rebuild.
EMBLEM_POPUP = True
if EMBLEM_POPUP:
    a = "var p=pinProgress(em,emStage);"
    assert a in motion, a
    motion = motion.replace(a, "var p=em.classList.contains('popup')?1:pinProgress(em,emStage);")
    emblem = emblem.replace('<section class="emblem-pin"', '<section class="emblem-pin popup"', 1)
    a = '<p class="emblem-cap label">'
    assert a in emblem
    emblem = emblem.replace(a, '<img class="pop pop-l" src="images/roster/redress-cut.webp" alt="" width="550" height="1000" loading="lazy"><img class="pop pop-r" src="images/roster/twilek-stand-cut.webp" alt="" width="440" height="1000" loading="lazy">\n      ' + a, 1)
smooth = script_with('Smooth mouse-wheel scrolling')
bigword = script_with('Footer wordmark')
tap = script_with('Tap effects:').replace("'228th Black Skulls Corps'", "'228th Anime Tracker'")

# ---------- page ----------
page = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>228th Anime Tracker</title>
<meta name="description" content="The 228th's anime watch log: rate every season, score shows by category, track your watchlist and catch the news for your shows.">
<meta name="theme-color" content="#0a0a0b">
<meta property="og:title" content="228th Anime Tracker">
<meta property="og:description" content="Rate every season, score shows by category, track your watchlist and catch the news for your shows.">
<meta property="og:type" content="website">
<meta property="og:site_name" content="228th Anime Tracker">
<meta property="og:url" content="https://flanker228th.github.io/anime-tracker/">
<meta property="og:image" content="https://flanker228th.github.io/anime-tracker/og-image.jpg?v=3">
<meta property="og:image:secure_url" content="https://flanker228th.github.io/anime-tracker/og-image.jpg?v=3">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="228th skull emblem with the text 228th Anime Tracker">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://flanker228th.github.io/anime-tracker/og-image.jpg?v=3">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" sizes="192x192" href="https://228thblackskulls.github.io/favicon-192.png">
<link rel="apple-touch-icon" href="https://228thblackskulls.github.io/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Stencil+Display:wght@600;800&family=Barlow:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap">
{style}
<link rel="stylesheet" href="tracker.css?v={{VER_CSS}}">
</head>
<body>

{intro_html}<script>{intro_js}</script>

<div class="ticker" aria-hidden="true"><span>228TH ANIME TRACKER &nbsp;//&nbsp; <em>OFF DUTY</em> &nbsp;//&nbsp; EVERY SEASON GETS A VERDICT &nbsp;//&nbsp; SUB OR DUB, NO JUDGEMENT &nbsp;//&nbsp; FAN SERVICE RATED ZERO TO TEN &nbsp;//&nbsp; <em>WATCHLIST HOLDING</em> &nbsp;//&nbsp; 228TH ANIME TRACKER &nbsp;//&nbsp; OFF DUTY &nbsp;//&nbsp; EVERY SEASON GETS A VERDICT</span></div>

{nav}<main id="top">
  <section class="hero" id="hero">
    <canvas class="blot" aria-hidden="true"></canvas>
    <img class="hero-logo" src="images/roster/elf.webp" alt="" width="720" height="740">
    <div class="wrap">
      <p class="label grid-ref">WATCH LOG<br>SEASON BY SEASON</p>
      <p class="label"><b>228th</b> off duty &nbsp;·&nbsp; Crunchyroll, HIDIVE &amp; beyond</p>
      <h1><span class="num">228th</span>Anime Tracker</h1>
      <p class="lede">A 228th-themed home base for anime watchers. Keep every show you've watched, are watching and want to watch in one place, no matter if it's on Crunchyroll, HIDIVE or anywhere else.</p>
      <p class="lede">Rate each season, note dub or sub, and score it for action, romance, comedy, fan service and more. The site recommends new shows based on what you watch and posts daily news for the shows on your lists. It's free: make an account and your log saves to it, or import a list you've already started in Excel or Google Sheets.</p>
      <div class="cta">
        <a class="btn" href="#tracker" id="heroCta" data-wipe="The Watch Log">Open my log</a>
        <a class="btn ghost" href="#creed">How it works</a>
      </div>
    </div>
  </section>

  {emblem}<section class="words-pin" id="creed" aria-label="How it works">
    <div class="words-stage">
      <canvas class="globe" aria-hidden="true"></canvas>
      <img class="creed-art" src="images/roster/frieren-cut.webp" alt="" width="756" height="1200" loading="lazy">
      <div class="wrap words-wrap">
        <p class="creed">Every show you finish gets a <em>verdict.</em> Every season gets its own score. Fan service, romance, comedy and the rest are rated zero to ten, so the next pick is never a gamble. Your watchlist stays in one place, and the news finds you when your shows get <em>another season.</em> It is just anime. The log is <em>still sacred.</em></p>
      </div>
      <div class="wrap words-foot label"><span><b>00</b> &nbsp;—&nbsp; The code</span><span>228th · Off duty</span></div>
    </div>
  </section>

  <div class="stats" aria-label="Your log at a glance">
    <div class="wrap" id="counts">
      <div class="stat"><strong>Sign in</strong><span class="label">to see your log</span></div>
      <div class="stat"><strong>1–10</strong><span class="label">Every season rated</span></div>
      <div class="stat"><strong>0–10</strong><span class="label">Eight categories</span></div>
      <div class="stat"><strong>Weekly</strong><span class="label">News for your shows</span></div>
    </div>
  </div>

  <section class="block" id="tracker">
    <div class="wrap">

      <div id="authView" hidden>
        <div class="split">
          <div class="head reveal">
            <p class="label"><b>01</b> &nbsp;/&nbsp; Your log</p>
            <h2>Report in</h2>
            <p class="pull">Your log. Your verdicts.</p>
            <p class="authintro">Sign in to open your watch log, or create an account. Each person's log is private to them.</p>
          </div>
          <form class="authcard" id="authForm">
            <div class="seg" role="tablist">
              <button type="button" data-mode="in" aria-selected="true">Sign in</button>
              <button type="button" data-mode="up" aria-selected="false">Create account</button>
            </div>
            <label>Email<input type="email" id="email" autocomplete="email" required></label>
            <label>Password<input type="password" id="password" autocomplete="current-password" minlength="6" required></label>
            <button class="btn" type="submit" id="authSubmit">Sign in</button>
            <button class="linkbtn" type="button" id="forgot">Forgot password?</button>
            <p class="note" id="authMsg" role="status"></p>
          </form>
        </div>
      </div>

      <div id="appView" hidden>
        <div class="apphead">
          <img class="apphead-art" src="images/roster/kurisu-cut.webp" alt="" width="574" height="1000" loading="lazy">
          <div class="head reveal">
            <p class="label"><b>01</b> &nbsp;/&nbsp; Your log</p>
            <h2>The watch log</h2>
            <p class="label who" id="who"></p>
          </div>
        </div>
        <nav class="tabs" id="tabs" role="tablist"></nav>
        <div class="shelfbar" id="shelfbar" aria-hidden="true"></div>
        <div id="showView">
          <div class="newswrap" id="tabhead"><img class="news-art" id="tabArt" alt="" loading="lazy" hidden><div class="head newshead">
            <p class="label"><b id="thNum">02</b> &nbsp;/&nbsp; <span id="thKick"></span></p>
            <h2 id="thTitle"></h2>
            <p class="label" id="thSub"></p>
          </div></div>
          <div class="tools">
            <input type="search" id="q" placeholder="Search titles" aria-label="Search titles">
            <select id="sort" aria-label="Sort by"></select>
            <select id="fdub" aria-label="Dub filter"><option value="">Dub: any</option><option value="yes">Dubbed</option><option value="partial">Partly dubbed</option><option value="no">Sub only</option></select>
            <select id="fstatus" aria-label="Status filter"><option value="">Status: any</option></select>
            <button class="btn ghost" type="button" id="statsBtn">Expand all</button>
            <button class="btn" id="addBtn">Add show</button>
          </div>
          <div class="grid" id="grid"></div>
        </div>
        <div id="newsView" hidden>
          <div class="newswrap hasart"><img class="news-art round" src="images/roster/aqua.webp" alt="" width="720" height="740" loading="lazy"><div class="head newshead">
            <p class="label"><b>07</b> &nbsp;/&nbsp; Intel</p>
            <h2>The news</h2>
            <p class="label">New seasons, airing dates and dub news for the shows on your lists</p>
          </div></div>
          <div class="tools">
            <input type="search" id="nq" placeholder="Search news" aria-label="Search news">
            <select id="ndate" aria-label="News date"><option value="">Any date</option></select>
            <div class="chips" id="nchips"></div>
          </div>
          <p class="recnote" id="nupdated"></p>
          <div class="news" id="news"></div>
        </div>
        <div class="foot">
          <button class="linkbtn" id="importBtn">Import list</button>
          <button class="linkbtn" id="exportBtn">Export my data</button>
          <button class="linkbtn" id="signOut" hidden>Sign out</button>
          <span class="note" id="status"></span>
        </div>
      </div>

    </div>
  </section>
</main>

{footer}

<div class="sheet" id="sheet" hidden></div>

<script>{motion}</script>
<script>{smooth}</script>
<script>{bigword}</script>
<div id="px" aria-hidden="true"><canvas></canvas><div class="px-load"><div class="px-label"></div><div class="px-bar"><i></i></div><div class="px-pct">000%</div></div></div>
<script>{tap}</script>
<script src="config.js?v={{VER_CFG}}"></script>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.99.3/dist/umd/supabase.js"></script>
<script src="app.js?v={{VER_JS}}"></script>
</body>
</html>
'''
# cache-busting: phones keep old copies of tracker.css / app.js, so version them by content
import hashlib, os
_root = os.path.dirname(os.path.abspath(OUT))
_v = lambda f: hashlib.sha1(open(os.path.join(_root, f), 'rb').read()).hexdigest()[:8]
page = page.replace('{VER_CSS}', _v('tracker.css')).replace('{VER_JS}', _v('app.js')).replace('{VER_CFG}', _v('config.js'))
# pixel-wipe label: a link's data-wipe text wins over its button text
old = "var t=(a._orig||a.textContent||'')"
assert old in page, 'wipe label code not found'
page = page.replace(old, "var t=(a.dataset.wipe||a._orig||a.textContent||'')")
open(OUT, 'w').write(page)
print('wrote', OUT, len(page))
