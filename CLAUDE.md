# המסך: home screen for a TV, with a phone remote

One system in four parts, for the owner's Mi Box (`MIBOX4`, Android TV 12) and his iPhone. UI text is Hebrew, right to left.

| Part | Where | Runs on |
| - | - | - |
| Phone app (PWA, React + TypeScript) | `index.html`, `src/phone` | https://pini-tv-board.vercel.app |
| TV page (plain TypeScript, 1920x1080) | `tv/index.html`, `src/tv` | the same site, `/tv/`, inside the Android app's WebView |
| Android TV app (Java, no Gradle) | `android` | the box; it is the launcher, screensaver and remote service |
| Database | `supabase/schema.sql` | Supabase project `home-screen` |

`src/shared` is used by both pages. `api/feeds.js` is a Vercel function for calendar, news and markets.
Private details (address of the box, signing key, project ids) are in `CLAUDE.local.md`, which is not in git. This repository may be public: never commit the key, tokens, addresses or photos.

## How to talk to the owner

- Hebrew, short, no em dashes. Give English technical terms, but do not mix them in ways that scramble the line.
- He asks for the result, not the steps. Say plainly what was checked on the real devices and what was not.
- Keep code minimal: no features beyond the request, no speculative options, touch only what the task needs.

## Open work, in order

### 1. The phone app's new design
He approved it as pictures (home, remote, arranging the screen) and it is built on this basis; `DESIGN.md` holds its rules, and all styling is in `src/phone/phone.css`. Still to do: check it on his iPhone (the keyboard over the line where notes are written, the status bar in light and dark, the clock strip in an app added to the home screen earlier), then deploy.
- Three earlier looks were rejected, so do not go back to them: navy with amber cards; blurred TV picture as the ground, glass surfaces and yellow note paper (both Heebo); a moulded grey-green remote with raised keys and green displays (Rubik, Handjet). He asked for "modern, contemporary".
- For a new screen or a large change, show him a picture first and build after he agrees.
- Signs of generic AI design he does not want: arrows on every button, dot separators, small labels above headings, cream background with an italic word, sparkle icons, everything inside cards, the word "quiet", numbered sections, pulsing dots, blurred glow behind the hero, Instrument Serif, cards with a coloured side border, three icon cards in a row, a pill above the headline, invented statistics, two-word sentences, fade in on scroll, dithering.
- Hebrew typefaces only from families with real Hebrew letters. Check on a 390x844 screen, with the iPhone's safe areas, and on his phone.

### 2. Turn the TV on from the phone
In standby the box suspends within about 20 seconds and leaves the network, so nothing reaches it. So it is never sent there: "off" on the phone stops the players, writes `command.off` and brings the home screen forward, and the TV page turns black. "On" removes it. Built and tried on a PC with a simulated box; still to do: deploy, and check on the box after a few hours off.
- The box falls asleep by itself after three hours unless this was run once: `adb shell settings put secure sleep_timeout -1` (it was 10800000).
- The TV itself is not smart and is turned on and off with its own remote. It ignores CEC: the shell user may send, but every message came back "no ack" (2026-12-23). Do not try CEC again unless the cable or the TV changed.
- The power button of the box's own remote still puts it in real standby, and then only that remote wakes it.
- Tried and failed: a held partial wake lock with a high-performance Wi-Fi lock, and a battery-optimisation exemption. He does not want an infrared transmitter.
- Others wake this box over Bluetooth (an ESP32 or a Linux machine beside it that asks to pair). A web app on an iPhone cannot. Not tried here.
- A note sent while the screen is off still appears over the black page (`HomeService.arrived` does not know about `command.off`).

### 3. Check on the real devices
- A square photo should be seen whole on the TV, melting into the screen (`src/shared/frame.ts`). Seen only in a browser so far.
- Captions key (175) in YouTube, Netflix and Disney+, and channel keys (166, 167, 172, 229) in Partner TV and Cellcom. Protected video comes out blank in a screenshot, so ask him to look. Partner TV hung on its loading screen when tried.
- Scanning the QR code with an iPhone, and the iPhone's tick on a press (`tap` in `src/phone/motion.ts`).

## Commands

```
npm install
npm run dev                         # phone at /, TV page at /tv/ ; add --host to open it on the iPhone
npm run build                       # type check and build
node --test test/access.mjs test/calendar.mjs     # access rules run against the LIVE database
test/run.sh                         # full tour: real box code + TV page + phone in a browser, pictures in test/shots
```

The camera works only over https, so test QR scanning on the deployed site.

`test/run.sh` needs bash, Java 11+, Python Playwright, ffmpeg, a landscape photo at `test/pic.jpg` and `org.json` as `test/json.jar` (Maven Central, `org.json:json`). Compile once, from `test`:
`javac -cp json.jar -d out ../android/src/il/pini/home/Cloud.java ../android/src/il/pini/home/Socket.java Box.java`.
Each run leaves a test home in the live database, which holds 20 at most. Remove yours afterwards by id, and never touch the owner's.

`node test/t.mjs` is a stand-in phone for checks on the box: `join <code>`, then `p key "k 21"`, `p volume 7`, `note id "text" name`, `st`. End with `bye`, so it does not stay in his list of phones.

### Android app
```
cd android && VERSION=18 SDK=/path/to/android-sdk ./build.sh      # last installed: 17, always go up
adb connect <box>:5555 && adb install -r home.apk && adb shell input keyevent 3
```
- `build.sh` was written for Linux: on Windows use WSL. It needs build-tools 36.0.0 and platform android-31.
- Put the owner's `home.jks` in `android/` first. Without it `build.sh` makes a new key, and then the update will not install over the present app.
- **Never `am force-stop il.pini.home`**: it clears the accessibility permission. After an install check `settings get secure enabled_accessibility_services`.
- The stock launcher is disabled, so this app is the only home screen. Do not uninstall it without enabling `com.google.android.tvlauncher` again.

### Deploy
Pushing does not deploy by itself as far as is known. Deploy `main` to production on Vercel, then check that the new asset name is in the served page. The TV page reloads itself within half an hour of a new build. The iPhone app must be closed and opened again.

## How it works

- **State.** A phone writes `notes`, `settings` and `photos` through `change_home(token, changes)`, a list of `[path, value]`. The box writes `tv`. Every change is broadcast on the home's channel, whose name is a long secret. The database drops empty lists; see `settingsOf`.
- **Presses** on the remote go straight over the channel as a `press` broadcast `{action, value}` and are stored nowhere. `HomeService.perform` and `HomeService.remote` list them.
- **Keys in any app.** `Remote.java` speaks the ADB protocol to the box's own port 5555 and starts `Keys.java` there as the shell user. That is why USB debugging stays on; the owner chose this. `tv.remote` is `ready`, `ask` or `off`. A phone sends `attend` while the remote is open.
- **Typing.** English is typed as keys. Hebrew is put on the clipboard and pasted (key 279). YouTube and Spotify also take a search link.
- **Players.** `Playing.java` uses notification access only to see and control media sessions. It must never read notifications.
- **Notes** appear in `NoteCard.java`, an overlay above any app. Players are paused and go on afterwards; a live channel is muted.
- **Volume** is counted in the TV's own steps. The phone ignores the TV's reports while a finger is on the bar and for three seconds after, or the bar jumps.
- **Pictures.** `frame.ts` draws the background for the TV and for the phone's editor, so both look the same. Safari has no canvas blur, so `soft` makes one by scaling.
- **The box is slow.** Animate only `transform` and `opacity`, blur once per picture, and keep the row of apps at 60 fps.
- The TV's own Google remote service refuses connections from the box itself. Do not try to get around that.
