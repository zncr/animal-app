# Shia Lectures: owner's guide

You can stop after any step. Step 1 alone gives you a working app on your own phone, for free.

| Step | What you get | Cost |
|---|---|---|
| 1. Install the app | Library, search, Islamic calendar, videos, your own audio files | Free |
| 2. Install the website plugin | Audio and downloads for everyone, speaker photos | Free |
| 3. Turn on the AI finder | "Describe what you need" search | Pay per question |
| 4. Turn on alerts | A notification when you publish | Free |
| 5. Publish in the stores | Anyone can install it | Google $25 once, Apple $99 a year |

## 1. Install the app on your Android phone

1. Open `shia-lectures.apk` on the phone.
2. Android asks whether to allow installs from the app you opened it with. Allow it, go back, and tap **Install**.
3. Play Protect may warn that it does not know the developer. That is normal for an app that is not in the Play Store.

From 30 September 2026 Google is adding extra checks to apps installed this way, first in Brazil, Indonesia, Singapore and Thailand, and everywhere from 2027. If your phone refuses the app, the simplest answer is Google's free **limited distribution** account. It covers up to 50 devices and needs no ID check: <https://developer.android.com/developer-verification/guides>. Register the version you build in step 4, because that one is signed with your own key. The file from step 1 uses a shared test key.

An iPhone cannot install an app from a file. It needs the Apple account in step 5.

### Videos that will not play

In a sample of 200 of your videos, 10 were private, removed or blocked from playing outside YouTube, so expect about 1 in 20. The app says so and offers **Open in YouTube**. They will be broken on your website too.

### Listening to audio straight away

Your lectures are YouTube videos, and YouTube does not allow apps to pull the audio out of them. So a lecture can be downloaded once it has an audio file. If you have a recording on your phone, open the lecture and tap **Add audio from phone**. It then plays with the screen off and without internet, on that phone only.

## 2. Install the website plugin

Your site needs PHP 8.1 or newer (**Tools > Site Health > Info > Server** shows it). Make a backup first, as with any new plugin.

1. In WordPress go to **Plugins > Add New > Upload Plugin**, choose `shia-lectures-app.zip`, then **Install Now** and **Activate**.
2. Its page is under **Settings > Shia Lectures App**.
3. In the app, open **Settings > Check for new lectures**. It also checks by itself, at most once an hour.

### Adding audio

Only add recordings that are yours, or that the speaker or centre has agreed to let you share.

- **One lecture:** edit it, find the **App audio** box, and choose a file beside each video.
- **A whole series:** in the same box, use **Choose several files, in order**.
- **Many lectures:** name each file with its YouTube id and upload them all in **Media**. For `youtube.com/watch?v=iS4cyWnG3zA` the file is `iS4cyWnG3zA.mp3`. Each one attaches itself.

MP3 at 64 kbps mono suits speech, at about 30 MB an hour. If uploads are refused, your host's upload limit is too low, and they can raise it.

## 3. Turn on the AI finder

1. Create an account at <https://platform.claude.com>, add credit, and set a monthly spending limit.
2. Create an API key and paste it into **Settings > Shia Lectures App**. Never put it in the app itself or send it to anyone.
3. Choose a model. My estimates per question are about 4 cents for Opus 5.6, 2 cents for Sonnet 5.6 and a tenth of a cent for Haiku 5.5. Prices change, so check your first day's bill.

**Questions per day** caps the total. Repeated questions are free for three days. If Claude declines a question, another Claude model is tried automatically. Opus 5.6 requires Anthropic to keep requests for 30 days.

The finder only sees lecture titles. It suggests lectures and is told not to give rulings.

## 4. Turn on alerts

Alerts need the app to be rebuilt once with your own Expo and Firebase accounts, both free. This needs a computer with Node.js, or ask Claude to do the commands with you.

1. Create an account at <https://expo.dev>. In this folder run `npm install`, then `npx eas-cli@latest login` and `npx eas-cli@latest init`. That writes your project id into `app.json`.
2. At <https://console.firebase.google.com> create a project and add an Android app with the package name `org.shialectures.app`. Save its `google-services.json` in this folder, and add `"googleServicesFile": "./google-services.json"` to the `android` part of `app.json`.
3. In Firebase go to **Project settings > Service accounts > Generate new private key**. Upload that file with `npx eas-cli@latest credentials` (Android, Google Service Account, push notifications). Keep it private and out of this folder.
4. Build and install the new version: `npx eas-cli@latest build --platform android --profile phone`. Uninstall the first version before installing this one, because it is signed with a different key. That clears saved lectures and downloads.
5. In WordPress, tick **Alert people about five minutes after a lecture is published**.

iPhone alerts are set up during the first iPhone build. Say yes when it offers to create a push key.

## 5. Publish in the stores

### Before either store

- Add to your website's privacy page that the app stores an anonymous alert address and followed speakers if someone turns alerts on, and that finder questions are sent to Anthropic. The app has no accounts, adverts or tracking.
- Have permission for the recordings and speaker photos you use. Both stores can ask.
- Take screenshots on your phone for the listing.

### Google Play

1. Register at <https://play.google.com/console> ($25, once) and verify your identity.
2. Build: `npx eas-cli@latest build --platform android --profile production`, then upload the `.aab` file in the Play Console.
3. With a new **personal** account you must first run a closed test with at least 12 people for 14 days in a row. An **organisation** account does not have this rule.

### Apple App Store

1. Turn on two-factor authentication for your Apple Account and enrol at <https://developer.apple.com/programs/enroll/> ($99 a year), using your legal name and your own card. Registered nonprofits can ask for the fee to be waived.
2. Build: `npx eas-cli@latest build --platform ios --profile production`. No Mac is needed.
3. Send it: `npx eas-cli@latest submit --platform ios`. Try it yourself in TestFlight, then submit for review in App Store Connect.
