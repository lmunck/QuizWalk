# QuizWalk documentation

| Document                             | What it covers                                                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| [`spec.md`](spec.md)                 | What the app does: roles, every screen, the game rules, the data model, security rules, functions, privacy, design |
| [`architecture.md`](architecture.md) | How the app and backend are built: structure, data access, offline, sign-in, scoring, location, pocket mode        |
| [`generation.md`](generation.md)     | _Generate for me_: routes from the map view, naming stops, choosing questions, the question bank, languages        |
| [`development.md`](development.md)   | Running locally against the emulators, building for phones, setting up a Firebase project, testing with people     |
| [`operations.md`](operations.md)     | Deploying, secrets, App Check, the question bank scripts, reports and moderation, retention, costs                 |
| [`store/`](store/checklist.md)       | The App Store and Google Play listings, review notes, screenshots and videos, and where the release stands         |

Elsewhere in the repo:

- [`content/question-bank/README.md`](../content/question-bank/README.md): the seed question files,
  their format and the rules every question follows.
- [`design/README.md`](../design/README.md): the design reference.
- [`app/AGENTS.md`](../app/AGENTS.md): notes for working on the Expo app.

Code comments refer to these documents by section: `docs/spec.md §8`, or
`docs/architecture.md, Pocket mode` for a heading.
