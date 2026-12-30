# Drishti · দৃষ্টি

**An AI agent that uses an Android phone on behalf of people who cannot see the screen.**

A screen reader reads out buttons one by one. Drishti takes a spoken request in Bangla, with English words mixed in, works through the apps on the phone until it is done, and says what happened. It also describes what is on the screen, including photos.

> "ইউটিউবে ছাম্মাক ছাল্লো গানটা ছেড়ে দাও"
> "ফেসবুকে এখন স্ক্রিনে কী আছে বলো"
> "মেসেঞ্জারে রাফিকে লেখো আমি দশ মিনিটে আসছি"
> "দারাজে এক হাজার টাকার মধ্যে হেডফোন খোঁজো"

> **Status:** early version. The app has been tested on an Android 14 emulator with scripted actions. It has not yet been tried with live Claude replies, or with Facebook, Messenger and Daraz on a real phone.

## What it does

| Ask for | What Drishti does |
|---|---|
| **YouTube** | Searches for a song or video and plays it |
| **Facebook** | Opens the feed, describes posts and photos, scrolls, likes, comments |
| **Messenger** | Reads chats, writes messages, starts audio or video calls |
| **Daraz** | Searches, reads out names, prices and ratings, compares products |
| **"What is on my screen?"** | Describes the current screen of any app |
| **"What is in front of me?"** | Opens the camera and describes the view |
| **Notifications** | Opens and reads them |

These are not separate integrations. Drishti works from what is on the screen, so the same agent can try any app.

## Safety

- **It asks before anything that is hard to undo.** Before it presses a button such as Send, Call, Post, Order, Pay or Delete, Drishti says what it is about to do and waits for a spoken "হ্যাঁ" or "yes". This check is in the app's code, not left to the AI. It recognises buttons by their labels in Bangla and English, so a button with an unusual label can be missed.
- **It does not read or fill in password fields.** The user types those.
- **It can be interrupted.** Triggering Drishti again stops the current task.
- **Text on the screen is treated as information, not as instructions**, so a post saying "send me money" is not a command.

### Privacy

While a command is running, the text on the screen, and screenshots when they are needed, are sent to Anthropic's Claude API. That can include private messages. Drishti does not send anything between commands. Speech is turned into text by the phone's speech recognition service, which may use the internet.

## How it works

```mermaid
flowchart LR
  U([User]) -->|voice| STT[Speech to text]
  STT --> A[Agent loop]
  A <-->|screen, next action| C[Claude API]
  A --> G{Hard to undo?}
  G -->|no| S[Accessibility service]
  G -->|yes, asks first| U
  S <-->|read, tap, type, scroll| P[Facebook, YouTube, ...]
  A -->|voice| U
```

1. The user holds **Volume Up**, in any app, and speaks.
2. The agent sends the request to Claude together with a set of tools: open an app, read the screen, take a screenshot, tap, type, scroll, go back, ask the user.
3. Claude picks an action, Drishti's Android accessibility service carries it out, and the new screen goes back to Claude.
4. This repeats until the task is done. The answer is spoken aloud.

| Path | Contents |
|---|---|
| [`App.tsx`](App.tsx) | Setup steps and the full-screen talk button |
| [`src/agent.ts`](src/agent.ts) | The Claude tool-use loop |
| [`src/safety.ts`](src/safety.ts) | Decides which actions need a spoken yes |
| [`src/voice.ts`](src/voice.ts) | Listening and speaking |
| [`modules/drishti-accessibility`](modules/drishti-accessibility) | Kotlin accessibility service and its JavaScript interface |

Built with React Native, Expo, TypeScript, Kotlin and Claude Opus 5.6.

## Install

You need an Android 11 or newer phone and a [Claude API key](https://platform.claude.com/). Using the API costs money; it is billed to that key.

1. Open the latest successful run under [Actions → Build APK](https://github.com/isratarna/Drishti/actions), download `drishti-apk`, unzip it and install the APK. GitHub asks you to sign in to download it.
2. Make sure the phone has a Bangla voice: *Settings → Accessibility → Text-to-speech*. Without one, Drishti may stay silent.
3. Open Drishti, allow the microphone and enter the API key. The key is stored encrypted on the phone.
4. Open the accessibility settings from the app, choose **Drishti** and turn it on.
   If Android says the setting is restricted, go to *Settings → Apps → Drishti → ⋮ → Allow restricted settings* and try again.
5. Hold **Volume Up** for about half a second and speak.

A sighted person may need to help with this setup once.

## Develop

Needs Node.js 22 or newer, JDK 17 and the Android SDK. Expo Go cannot run Drishti, because it contains its own native code.

```bash
npm install
npm run android   # build and run on a connected phone
npm test          # agent loop and safety checks, no API key needed
npm run typecheck
```

Every push to `main` builds an APK with [GitHub Actions](.github/workflows/build-apk.yml).

## Limits

- **Android only.** iOS does not allow one app to operate another.
- Apps that block screenshots, such as many banking apps, cannot be described from a picture.
- Apps change their layouts, and Drishti can misread a screen. Check important things with someone you trust.
- The API key is kept on the phone, which is fine for personal use. A public release should call Claude through a server instead.
