# Recipe Scale

A tactile, offline-first recipe index card scaler for phones, tablets, and desktop browsers. Live site: [peterkuo.github.io/recipe-scale](https://peterkuo.github.io/recipe-scale/) · Browse all tools: [Web Apps Directory](https://peterkuo.github.io/webApps/)

> Currently published as **`v002 · Beta`** — all core scaling, prep check-off, local card management, and offline features work cleanly.

## What it does

- **Anchor-based proportional scaling:** Only have 2 eggs or 180 g of flour? Tap any ingredient amount on the card, enter what you have on hand, and every other quantity rescales immediately with tabular numerals that never jitter.
- **Quick ratio presets & custom multiplier:** Jump straight to `½×`, `1×`, `1.5×`, or `2×`, or tap the multiplier readout (`×1.00`) to enter any custom factor (`0.01–100`).
- **Prep check-off with Undo:** Cross off measured ingredients as you cook. Clearing marks includes an Undo action in case of a mis-tap.
- **Multiple local recipe cards:** Includes 3 classic starter cards (*Japanese Soufflé Pancakes*, *Classic Buttermilk Scones*, *Basic Pizza Dough*). Create, edit, duplicate, delete (two-tap confirmation), or paste plain-text ingredient lines to add cards quickly.
- **Copy scaled recipe:** Copy the currently scaled title, multiplier, ingredients, and method notes as clean plain text.
- **Kitchen Wake Lock:** Keep the screen awake while cooking using the standard Screen Wake Lock API (never silent audio).

## Privacy and storage

All custom recipe cards, scaling factors, and prep check-offs stay strictly inside your browser's `localStorage`. Nothing is uploaded, and no account is required. Sharing from **? → Share this tool** shares only the public URL of the app, never your saved recipes.

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page views under the fixed path `/recipe-scale/` with a fixed title and random cache buster. URL parameters, fragments, recipe contents, and user actions are never sent. Local previews, offline launches, and downloaded HTML files skip counting.

## Updates and offline use

Browser tabs check for a new release when opened or reloaded. An installed home-screen app keeps a separate copy and only updates when you choose **? → Check for updates and install**. Both modes remain usable offline with their last cached copy.

Press `Ctrl+S`, `⌘S`, or **? → Download offline HTML** to save a standalone single-file HTML copy that never auto-updates. Download it again whenever you want a newer version.

- **iPhone / iPad (Safari):** Share → Add to Home Screen → Add.
- **Android (Chrome):** Menu `⋮` → Install or Add to Home screen.

Supports 18 languages (`en`, `zh-TW`, `zh-CN`, `ja`, `ko`, `es`, `pt`, `fr`, `de`, `it`, `ru`, `tr`, `ar`, `hi`, `bn`, `id`, `vi`, `th`), automatically matching the browser's primary language (falling back to English).

## Limitations

- Screen Wake Lock availability depends on browser support, HTTPS/localhost context, and device battery-saver policies.
- Recipes are saved per browser/device (no cloud sync).

## Development

Requires Node.js 22.15+ (or 24+) and Git. Run from the repository root:

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Preview at `http://127.0.0.1:4173/`. Run `node tools/publish.mjs` only when authorized on a clean `main` branch.

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
