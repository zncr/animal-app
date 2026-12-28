# Shia Lectures

iPhone and Android app for [shialectures.org](https://shialectures.org), with a companion WordPress plugin. Site owners should start with [GUIDE.md](GUIDE.md).

## Working on it

```sh
npm install
npm start            # development server
npm test             # data, calendar and search tests
npm run typecheck
npm run seed         # refresh the starter library that ships inside the app
```

| Path | What it holds |
|---|---|
| `src/app` | Screens (Expo Router) |
| `src/components` | Shared pieces, the audio panel and the YouTube player |
| `src/data` | Catalogue, search, Hijri calendar. No React Native, so it runs in plain Node |
| `src/lib` | Sync, playback, downloads, alerts, saved state |
| `assets/data/catalogue.json` | Starter library. The app then fetches only what changed |
| `wordpress-plugin` | The plugin, its tests and `build-zip.sh` |

`ios/` and `android/` are generated, so change native settings in `app.json`.

## The plugin

`wordpress-plugin/build-zip.sh` makes `dist/shia-lectures-app.zip`. To run its tests, link the plugin into a throwaway WordPress that has some lectures, never the live site (they clear the plugin's settings and devices), then:

```sh
composer install --working-dir=wordpress-plugin/shia-lectures-app
php wordpress-plugin/tests/run.php /path/to/wordpress
```

The app works without the plugin. Audio from the website, speaker photos set in WordPress, alerts and the AI finder appear once it is active.
