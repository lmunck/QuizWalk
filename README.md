<p align="center">
  <img src="design/icon/icon.svg" width="112" height="112" alt="The QuizWalk icon: a map pin with a question mark at the end of a dotted trail">
</p>

<h1 align="center">QuizWalk</h1>

<p align="center"><strong>Turn any walk into a quiz.</strong></p>

<p align="center">
  A creator makes a walk from the map in seconds, or builds one stop by stop. Teams walk to each
  stop, answer its question when they get there, and compete on a live leaderboard.
</p>

<p align="center">
  <a href="https://qualk.dk">qualk.dk</a> ·
  <a href="docs/README.md">Documentation</a> ·
  <a href="https://qualk.dk/privacy">Privacy</a>
</p>

![Four iPhone screens: joining a walk with a code, walking to a stop on the map, answering a question, and the final results](docs/images/players.jpg)

QuizWalk is a mobile app for iPhone and Android, made for school classes, families, team days
and friends who want more out of a walk around town, a park or a forest. It's on its way to the
App Store and Google Play, and Android testers are welcome: see [qualk.dk](https://qualk.dk/#test).

This repository holds all of it: the app, the backend, the question bank and the docs. It's
public while open-sourcing it is considered; see [Licence](#licence).

## How it works

![1. Make a walk: generate one from the map or place the stops yourself. 2. Share the code: teams join with a five-letter code or a link. 3. Walk to each stop: the question opens when you get there, even with the phone in a pocket. 4. Answer and compete: points for right answers and speed, standings as you go, results at the end](docs/images/how-it-works.svg)

**For players**, there's nothing to sign up for. Join with the code, a link or a QR code, as a
team or solo, with several players sharing one phone if you like. The map and a compass point to
the next stop; the question opens within its radius (40 m by default). Put the phone in a pocket
between stops and it buzzes when you arrive. A right answer scores 10 points, plus up to 5 for
speed. A stop you can't reach can be marked _I'm here_ or skipped, and a blocked way is reported
to the creator. Answers made offline count when the phone is back online.

**For creators**, a walk starts on the map:

![Four iPhone screens: generating a walk from the map, building a route by hand, sharing a join code with a QR code, and following teams live on the monitor](docs/images/creators.jpg)

- **Generate for me.** Zoom and turn the map to set the walk's size and direction, pick
  categories (or _Auto_), a difficulty (Kids, Mixed or Expert), 4–12 questions, and English or
  Danish questions. Tap _Refresh_ for a route and _Next_ for the questions.
- **Build it yourself.** Long-press the map, search for a place or add a stop where you stand.
  Drag pins, write questions, or swap in one from the question bank.
- **Share and open.** Publish to get a join code, a link, a QR code and a picture to share. Open
  the walk for a day (everyone walks together) or a week (teams walk when it suits them).
- **Follow it live.** The monitor shows each team's last known position and the leaderboard, and
  lets the creator skip a blocked stop for everyone or end the walk.

Creators sign in with Apple or Google; their walks are private, and only people given the code
can see one.

## Where the walks and questions come from

![How Generate for me works: the map view becomes four points, OpenRouteService routes a walking loop through them, stops are spaced evenly along it and named after nearby landmarks, and each stop gets a question](docs/images/generation.svg)

_Generate for me_ starts from the route, not from places, so it works as well in a forest as in a
city centre:

- **The route** is geometry plus [openrouteservice](https://openrouteservice.org): the visible map
  becomes four points, and a walking loop is routed through them on real footpaths. Stops are
  spaced evenly along it, so every one can be reached on foot, and the walk ends where it began.
- **Stop names** come from landmarks near each stop: places with a
  [Wikipedia](https://www.wikipedia.org) article, Apple Maps' landmarks on iPhone, or
  [OpenStreetMap](https://www.openstreetmap.org); a stop with nothing nearby takes its street's
  name.
- **Trivia questions** come from a bank of about 10,500 English and 2,800 Danish questions written
  ahead of time. The seed bank was written by Claude and reviewed by a second, stricter Claude
  model; the rest were written by Gemini and fact-checked by a different, stronger Gemini model.
  Questions that fail a check are dropped.
- **Local questions** about places on the route are built from [Wikidata](https://www.wikidata.org)
  facts at once, and written from the place's Wikipedia article in the background for the next
  walk that passes. They are marked _Check this answer_ for the creator.

Generating a walk takes a few seconds and never waits for a language model. Creators see, edit
and swap every question before publishing. Players can report a question, and a question that
many teams get wrong is taken out of use until it's reviewed. The details are in
[`docs/generation.md`](docs/generation.md).

## How it's built

![The app reads and writes Firestore directly, which works offline, and calls Cloud Functions for anything authoritative; only the functions call the outside services](docs/images/architecture.svg)

| Part     | What                                                                                                                |
| -------- | ------------------------------------------------------------------------------------------------------------------- |
| App      | [Expo](https://expo.dev) SDK 58, React Native and TypeScript, one codebase for iOS and Android, Expo Router         |
| Backend  | [Firebase](https://firebase.google.com): Firestore, Auth, Cloud Functions (2nd gen, TypeScript), Hosting, App Check |
| Maps     | Apple Maps on iPhone, Google Maps on Android (react-native-maps)                                                    |
| Services | openrouteservice (routes), Overpass and Wikipedia/Wikidata (places and facts), Gemini (questions), Expo Push        |
| Shared   | `shared/`: the game rules, scoring, geometry and contracts, used by the app and bundled into the functions          |

A few things shape the design:

- **Playing works offline.** Teams write their answers and progress straight to Firestore, which
  queues them without a network. Scores are worked out on the server from those answers.
- **Security rules decide who writes what.** Anything that must be authoritative (publishing,
  opening a walk, scores) or needs a secret key goes through Cloud Functions.
- **Location is "When In Use" only.** Pocket mode keeps guiding after _Start walk_ with the
  screen off, without ever asking for "Always".

More in [`docs/architecture.md`](docs/architecture.md).

## Repository layout

| Folder                                            | What                                                                       |
| ------------------------------------------------- | -------------------------------------------------------------------------- |
| [`app/`](app)                                     | The Expo app: routes in `app/src/app/`, data, location, features and theme |
| [`shared/`](shared)                               | Pure TypeScript shared by app and functions, with unit tests               |
| [`functions/`](functions)                         | Cloud Functions: walks, generation, routing, places, the question bank     |
| [`rules-tests/`](rules-tests)                     | Tests for `firestore.rules` against the emulator                           |
| [`hosting/`](hosting)                             | qualk.dk: the landing page, join links, the privacy policy                 |
| [`content/question-bank/`](content/question-bank) | The seed questions, in English and Danish                                  |
| [`design/`](design)                               | The design reference and the app icon's sources                            |
| [`scripts/`](scripts)                             | Question bank tools, seeding, store graphics                               |
| [`docs/`](docs)                                   | The documentation                                                          |

## Getting started

You need Node 22 and npm; the emulator tests also need Java 21 or newer.

```bash
npm install
```

```bash
npm run format:check && npm run typecheck && npm run lint && npm test
```

```bash
npm run test:rules && npm run test:functions
```

To run the app on the iOS simulator against local Firebase emulators, with no accounts needed:

```bash
npm run build -w functions && npx firebase emulators:start --only auth,firestore,functions --project demo-qualk
```

```bash
cd app && QUALK_EMULATORS=1 npx expo run:ios
```

[`docs/development.md`](docs/development.md) covers seeding a walk to play, the Android emulator,
running on phones and building with EAS.

## Documentation

| Document                                       | What it covers                                                        |
| ---------------------------------------------- | --------------------------------------------------------------------- |
| [`docs/spec.md`](docs/spec.md)                 | What the app does: screens, game rules, data model, security, privacy |
| [`docs/architecture.md`](docs/architecture.md) | How the app and backend are built                                     |
| [`docs/generation.md`](docs/generation.md)     | Generated walks, the question bank and quiz languages                 |
| [`docs/development.md`](docs/development.md)   | Running, building and testing                                         |
| [`docs/operations.md`](docs/operations.md)     | Deploying and running the live service                                |
| [`docs/store/`](docs/store/checklist.md)       | The App Store and Google Play listings and release status             |

## Privacy

Players need no account. Location is used only during a walk and while building one, and only
the team's last known position is uploaded, visible to the walk's creator alone and deleted 30
days after the walk ends. There are no ads, no analytics and no tracking. Anyone can delete their
data from Settings in the app. The full policy is at [qualk.dk/privacy](https://qualk.dk/privacy).

## Data and credits

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, available
  under the Open Database Licence.
- Routes by [openrouteservice](https://openrouteservice.org) (HeiGIT).
- Place facts from [Wikidata](https://www.wikidata.org) (CC0) and text from
  [Wikipedia](https://www.wikipedia.org) (CC BY-SA), used to write questions.
- Maps by Apple Maps and Google Maps.
- Typefaces: [Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk) and
  [Inter](https://fonts.google.com/specimen/Inter), under the SIL Open Font License.

## Licence

No licence has been chosen yet, so all rights are reserved for now. The code is public so it can
be read while open-sourcing QuizWalk is considered; a licence will be added here if it is.

© 2026 NulKommaFire, Denmark.
