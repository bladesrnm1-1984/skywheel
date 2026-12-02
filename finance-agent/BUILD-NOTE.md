# Hearth: build notes

Hearth is a household finance checkup: forgotten subscriptions, debt payments, month-over-month bills
and unusual spending, from bank CSV exports. Everything runs on the device; the app makes no network requests.

Working name "Hearth". Saved data lives under the localStorage key `hearth.v1` on the origin
`https://hearth.app.local/` (iOS and Android). **Never change either**, or users lose their data, even if the
app is renamed.

## Layout

```
finance-agent/
  household_finance/   Python reference engine + optional Claude CLI agent (desktop use)
  app/
    src/engine.js      on-device engine, a port of household_finance/analysis.py (parity-tested)
    src/csv.js         CSV import (same column rules as data.py)
    src/insights.js    safe to spend, budgets, cash flow, bill calendar, month review, goals, net worth, daily insight
    src/content.js     "Go deeper" text, research section, sources
    src/ui/NN-*.js     UI modules, joined in number order into one private scope by build.py:
                       00-core (state, migration, icons, category look), 10-charts, 20-home, 30-spending,
                       40-bills, 50-goals, 60-more (import/backup), 70-review (story), 90-main (routing/events)
    src/style.css, src/shell.html
    backups/           dated copies of dist/hearth.html from before big changes
    build.py           inlines everything into one HTML file and writes the native copies
    dist/hearth.html            full page (native shells, tests)
    dist/hearth-artifact.html   web artifact body
    tests/*.test.js    Playwright browser tests (node --test)
  native/ios/          Expo app: App.js (full-screen WebView), bridge.js, hearth-html.js (generated)
  native/android/      Gradle project: MainActivity (WebView), HearthBridge, AlertScheduler/Receiver
  tests/               pytest: Python engine, JS-vs-Python parity, mocked Claude agent, browser suite
```

## One page, three shells

`python app/build.py` builds once and writes:
- `app/dist/hearth-artifact.html` → publish as the web artifact (same file path keeps the same URL):
  https://claude.ai/artifact/FozX17YLq1BAdBtkyBNGTo
- `native/ios/hearth-html.js` (`module.exports = "<html…>"`)
- `native/android/app/src/main/assets/index.html`

No `patch_html.py` step is needed: the page checks for `window.HearthNative` at runtime. With it, the page shows
"Save file" for backups and the charge-reminder switch, and sends reminders and widget data to the phone.

Bridge (`window.HearthNative`): `haptic(kind)`, `saveFile(name, text)`, `scheduleAlerts(json)`
(list of `{date,title,amount}`, empty when reminders are off), `setWidget(json)`.
Page hooks for the shells (`window.HearthApp`): `importText(name, text)`, `go(tab)`, `toast(msg)`,
`back()` (Android back button: closes a sheet, else goes Home, else returns false).

## Changing the app

1. Edit files in `app/src/`. Keep engine.js in step with analysis.py; the parity test fails if they disagree.
2. `python app/build.py`
3. `python -m pytest -q` from `finance-agent/` runs everything (about a minute): engine, parity, feature tests,
   the crawl (10 data profiles incl. XSS names, 1901 and 2099 dates, leap day, DD/MM dates, huge amounts,
   empty file × 3 levels × 2 themes × 6 tabs, with Go deeper sheets), and the 390px overflow check.
4. Copy `dist/hearth.html` to a dated backup before risky changes.

## Release

1. Tests pass.
2. Publish `app/dist/hearth-artifact.html` (same path → same URL).
3. Bump versions: `app/VERSION`, `native/ios/app.json` `version`, Android `versionCode` (+1, must beat Play)
   and `versionName` in `native/android/app/build.gradle`. iOS build numbers rise automatically (EAS remote).
4. Android, on the PC: `native\android\Build-Android-Now.bat` → upload `app-release.aab`.
5. iOS: `cd native/ios && npm install && eas build -p ios --profile production --auto-submit`.

### First-time setup still needed (on N8's PC / accounts)
- **Bundle ID / package**: `com.bladesrnm1.hearth` on both. Change it before the first store upload if you
  want another; it can't change afterwards.
- **Android signing**: Hearth needs its own upload key. In a terminal on the PC (you type the passwords):
  `keytool -genkeypair -v -keystore %USERPROFILE%\keys\hearth-upload.jks -alias hearth -keyalg RSA -keysize 2048 -validity 10000`
  then create `native/android/keystore.properties` (not committed) with `storeFile`, `storePassword`, `keyAlias`, `keyPassword`.
- **Android Gradle Plugin version**: set to 8.13.0 (Gradle 8.14.3 wrapper) without being able to reach Google's
  Maven at first; it has since built successfully in the container. If Android Studio suggests a newer AGP, accept it.
- **EAS**: `eas init` in `native/ios` the first time to link the project to your Expo account.

## Android signing (since 2.2.0)
- The app is signed with N8's own key: `%USERPROFILE%\keys\hearth-upload.jks`, made once by `Make-Upload-Key.bat`,
  with its password in `native/android/keystore.properties`. Both stay on his PC and are never committed.
- `Build-Android-Now.bat` builds `app-release.apk` (install on the phone) and `app-release.aab` (Play) with that key, so
  every update installs over the last and keeps the phone's data. **Bump `versionCode`** for each build.
- The earlier `hearth-debug.keystore` was committed to the public skywheel repo, so it is retired: anyone could
  have copied it. Moving to the new key needs one uninstall: back up in Hearth, uninstall, install the new APK, restore.
- N8 chose this on 2026-12-02 (privacy over convenience): Claude does not send phone APKs any more.
- The cloud container can still compile-check: `echo sdk.dir=/opt/android-sdk > local.properties && gradle --no-daemon
  assembleRelease` gives an unsigned APK (not installable), which is enough to catch build errors.
- The root `build.gradle` pins Netty 4.1.118 for the build tools (the container's Maven mirror refuses the older one).

## Saved data (hearth.v1, version 2)
`txns, imports, cfg{debts, known_subscriptions, large_purchase_threshold}, settings{level, theme, sensitivity, alerts, sub}`,
`decisions, dismissed, rules{merchant: category}, overrides{txKey: category}, budgets{category: limit}, goals[], assets[],
netHistory{YYYY-MM: value}, reviewSeen`. `migrate()` in 00-core fills anything missing, so version 1 data loads unchanged
(tested). Old links (#subs, #debt, #unusual) map to the new tabs.

## Android widget
`HearthWidget` (4x2, resizable) shows safe to spend, the daily amount and the next three charges from the JSON the page
sends with `setWidget`. Long-press the home screen → Widgets → Hearth.

## PDF statement import
- `app/vendor/pdfjs-6.5.438/` holds Mozilla pdf.js (Apache 2.0, legacy build, unmodified). build.py embeds it as two
  strings (`window.HEARTH_PDFJS`); `src/ui/65-pdf.js` runs them as inline module scripts the first time a PDF is
  picked. The worker module sets `globalThis.pdfjsWorker`, so pdf.js runs on the main thread: no Worker, no
  network, works under the native page's CSP. This adds about 1.9 MB to the page.
- `src/pdfparse.js` turns the text into rows (dates, amounts, Withdrawals/Deposits/Balance columns, sections,
  signs, CR, Dec->Jan years). Every row goes through a review sheet before import.
- Test statements: `python sample_data/make_pdf_statements.py app/tests/fixtures` (answer keys in truth.json).
  Add a fixture for any real statement layout that reads wrong.

## Decisions
- Hearth's code stays in the public skywheel repo (N8, 2026-12-02); no move to a private repo. Pull request #1 was
  closed unmerged the same day. The web artifact is private to N8. Never commit signing keys or keystore.properties.
- No bank linking (SimpleFIN, Plaid, Teller): declined by N8 on 2026-12-01. Hearth stays CSV-import only and makes
  no network requests. Don't propose it again unless he asks.

## Not done yet (next candidates)
- iOS home-screen widget (Swift widget target via expo-target), reading the same `setWidget` data.
- PIN lock with on-device encryption of saved data (like Skywheel).
- Store work: screenshots (iPhone 1320x2868, iPad 2064x2752, Play 1080x1920) from the real app, privacy page,
  listings. Data safety: no data collected; no network access (the Android manifest has no INTERNET permission).
