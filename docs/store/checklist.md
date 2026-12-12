# Release status

Where QuizWalk stands on both stores, and what is left before release. Status as of
9 December 2026. Nothing has been sent for review.

The texts to paste are in [`app-store.md`](app-store.md), [`google-play.md`](google-play.md),
[`review-notes.md`](review-notes.md) and [`screenshots.md`](screenshots.md).

## What is left

**Android.** The closed test takes 14 days, so it goes first.

1. Play Console → Publishing overview → **Send 15 changes for review**. The changes are the store
   listing, the Location permissions and foreground service declarations, and the closed test's
   release **5 (3.0.0)**.
2. Find testers. <https://qualk.dk/#test> asks them to email the address of their phone's Google
   account to `privacy@qualk.dk`. Add each one to the "Owner" email list (Test and release →
   Closed testing → *Closed testing - Alpha* → Testers) and reply. The page links to the opt-in
   page, <https://play.google.com/apps/testing/com.lmunck.qualk>.
3. Once the closed test is approved and 12 testers have opted in, the 14 days start. Then
   Dashboard → **Apply for production**, and a production release with managed publishing on.
   That review needs an open demo walk and the review account (below).

**iPhone.** Submit while the demo walk is open, by about 14 December.

4. App Store Connect → version 3.0.0 → **Add for Review** → **Submit for Review**. Build 7, the
   review notes with demo walk `6R42N`, the review account and the header are all in place.
5. After approval: **Release This Version** (the version is set to manual release). That puts the
   app on sale and makes TestFlight work again.

**Afterwards.** End and delete the demo walk `6R42N` ([`review-notes.md`](review-notes.md) §3)
and the test walk `4C5A3` ("Pocket mode demo"). Put the store badges on `qualk.dk`
([`spec.md`](../spec.md) §12).

**Not required for release:** App Check enforcement ([`operations.md`](../operations.md), App
Check), and a link to `https://qualk.dk/privacy` from the shared privacy page on
nulkommafire.com.

## Before every submission

- **The review account** is an email-and-password account in Firebase (Authentication → Users),
  opened in the app with *Sign in with email*. A reviewer may delete it: check it is still there,
  and add it again with the same address and password if not. Its details are typed into both
  stores' sign-in forms ([`review-notes.md`](review-notes.md) §1, §2.1) and never written in the
  repo.
- **A demo walk** that is open for the whole review, with its code and end date in both review
  texts ([`review-notes.md`](review-notes.md) §3). `6R42N` is open until Wednesday 16 December
  2026 at 09:07.
- **Store texts** match the build: a change to anything a text describes updates
  [`app-store.md`](app-store.md) or [`google-play.md`](google-play.md) in the same pull request,
  and the texts are pasted whole.

## App Store

| Item              | State                                                                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Name              | **QuizWalk: Walking Quiz** ("QuizWalk" is taken)                                                                                                                         |
| Version           | 3.0.0 with build 7, ready for Submit for Review                                                                                                                         |
| Availability      | Every country except China mainland. Shows "Cannot Sell" until 3.0.0 is approved: Apple removed the old 2.0 under its App Store Improvement process, and an approved update restores it |
| TestFlight        | Unavailable until 3.0.0 is approved (Apple's removal notice says so). Test on an iPhone with an ad hoc `preview` build                                                  |
| Page              | App Information, version page, screenshots, App Preview and header, age rating (13+), content rights, App Privacy, privacy policy URL                                   |
| Review            | Notes with `6R42N`, the review account's user name and password                                                                                                         |
| Sign in with Apple | The Apple key is in Firebase (Authentication → Sign-in method → Apple), so deleting an account revokes the Apple sign-in                                                |
| DSA trader status | Non-trader                                                                                                                                                               |
| Builds            | Signed through the App Store Connect API key and uploaded with `xcrun altool`; Xcode 27.1 and the iOS 27.1 SDK                                                          |

## Google Play

| Item            | State                                                                                                                                                 |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| App             | `com.lmunck.qualk`, a Game in Trivia                                                                                                                 |
| Internal test   | Installed from Play; maps and Google sign-in work in that copy                                                                                       |
| Closed test     | *Closed testing - Alpha*: release **5 (3.0.0)**, all countries, the "Owner" tester list, feedback to `privacy@qualk.dk`. The 14 days haven't started |
| Listing         | Texts, icon, feature graphic, eight screenshots and the video                                                                                        |
| App content     | Every card, including Data safety, the Location permissions declaration and the foreground service declaration with its video                        |
| Sign-in details | The review account                                                                                                                                   |
| Signing         | Play App Signing. Its fingerprints are in Firebase, `hosting/.well-known/assetlinks.json` and the Android API key ([`google-play.md`](google-play.md) §6) |
| Permissions     | No `ACCESS_BACKGROUND_LOCATION` and no `AD_ID`; the three unused template permissions are blocked ([`google-play.md`](google-play.md) §5)           |
| Play Games on PC | Opted out (the app needs GPS and walking)                                                                                                           |

## Release builds

Release bundles are built on EAS with the `production` profile and kept in `docs/store/play/`,
which git ignores. The current ones are iPhone 3.0.0 (7) and Android 3.0.0 (versionCode 5).

## Store settings

These hold for both stores, and the texts depend on them:

- **British spelling** in all store copy. The App Store record's primary language is English
  (U.S.); one localisation serves every country.
- **Games → Trivia** on both stores; on the App Store with the subcategories Trivia and Family,
  and Travel as the secondary category.
- **Free**, with no ads or purchases; **manual release** on the App Store.
- **The support URL is the privacy page**, the page with the contact address; `privacy@qualk.dk`
  is also the public contact on Play.
- **Privacy forms declare everything as linked to the user**, since records are filed under a
  user ID. Push tokens count as Device ID; distance walked is a game score, not fitness data
  ([`app-store.md`](app-store.md) §8, [`google-play.md`](google-play.md) §4).
- **Alcohol references are declared**, because a few *Expert* bank questions are about drinks.
- **Play target audience 16–17 and 18+**: not aimed at children ([`spec.md`](../spec.md) §13).
- **Foreground service use case "Navigation"**, and no background location declaration: the
  bundle has no `ACCESS_BACKGROUND_LOCATION`. The app uses "When In Use" location only.
- **Screenshots are captioned on a plain canvas** in the app's colours, 1320 × 2868 and
  1080 × 1920 ([`screenshots.md`](screenshots.md)).
- **The EU trader status** is non-trader, which fits a free app run outside a business. If
  QuizWalk is ever run as a business, it changes in App Store Connect → Business, and Apple then
  publishes the business's address, phone and email on the EU listing.
