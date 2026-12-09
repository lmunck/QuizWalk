# Release checklist: from now to "submitted"

2026-11-28, updated 2026-12-09 · plan M5 row 4 (store listings, screenshots, privacy labels, review notes)

Your steps, in order. The texts to paste are in [`app-store.md`](app-store.md),
[`google-play.md`](google-play.md), [`review-notes.md`](review-notes.md) and
[`screenshots.md`](screenshots.md).

**Status on 2026-12-09.** Each step below ends with where it stands. Done: 2, 4, 5, 6, 7, 9, 10,
11, 12 and 16. Under way: 1, 3, 8, 13, 14 and 15. Nothing has been sent for review. "Not
confirmed" means no session has recorded it either way. **What is left is listed just below, in
order.**

## What is left (2026-12-09, night)

Only what needs you: sending something for review, and telling people about the test.

**Done on 2026-12-09:** content rights set to *Yes*; China mainland unticked; Google Play Games
on PC opted out; the demo walk **6R42N** made (open until Wed 16 Dec, 09:07) and put into both
stores' review texts ([`review-notes.md`](review-notes.md) §3); *Sign in with email* in the app
for the review account (PR #29), with email sign-in on in Firebase Auth and the privacy page
updated. Then, later that day:

- **The review account** is an email-and-password account in Firebase (Authentication →
  Users). Its address and password are typed into App Store Connect; the address is not written
  here. You signed in with it on your iPhone and played the reviewer path in
  [`review-notes.md`](review-notes.md) §1: it worked against the live backend.
- **iPhone build 3.0.0 (7)** is attached to version 3.0.0. It fixes Sign in with Apple for an
  account that already exists (PR #31), which failed in every build up to 6. Tried on your
  iPhone with an ad hoc build of the same commit, since TestFlight will not install the app
  (below).
- **The Apple key is in Firebase** (Authentication → Sign-in method → Apple): Services ID
  `com.lmunck.Qualk` (the bundle ID; Firebase saves the key only with a Services ID, and the app
  has no web sign-in), team ID `3JMZLMZVTS`, Key ID `JDWSSZK8GP` ("QuizWalk Sign in with Apple")
  and the `.p8`'s contents. The `.p8` is a secret: it stays out of the repo and chat. Tried on
  your iPhone: Sign in with Apple works, *Delete account and all data* removed the account from
  Firebase, and QuizWalk left Settings → your name → Sign in with Apple. So the review notes'
  promise that deleting an account revokes the Apple sign-in holds.
- **Play's sign-in details** now have the review account's address and password (you saved
  them).
- **Play's closed test** has a new release, **5 (3.0.0)**, with versionCode 5; release 3.0.0-4
  is superseded and versionCode 4 deactivated. Android needs no new build for PR #31: Google
  sign-in could already sign in again. The new release had no release notes; the old one's
  ("QuizWalk 3.0.0: turn any walk into a quiz.", en-GB) were added. Publishing overview ran
  its quick checks: "Your changes can now be sent for review", 15 changes.
- **App Store header**: the iOS 27 product page has a new, optional *Header* image. One is
  uploaded to version 3.0.0 ([`app-store.md`](app-store.md) §3). Search results keep the
  screenshots.
- **Apple's removal reasons are dealt with** (*Found on 2026-12-08* below): its notice also
  explains why TestFlight will not install the app.
- **A page for testers**: [`hosting/index.html`](../../hosting/index.html) is now an intro to
  the app with a *Help test QuizWalk on Android* section. It is on a Firebase preview channel
  (https://qualk-a173e--intro-6vzhiiss.web.app, until 16 Dec) and not yet on qualk.dk.

**Android (start first: the closed test takes 14 days).**

1. Publishing overview → **Submit 15 changes for review**.
2. Put the tester page live on qualk.dk (`npx firebase deploy --only hosting`) and share
   https://qualk.dk/#test. It asks testers to email the address of their phone's Google account
   to privacy@qualk.dk; add each one to the "Owner" email list (Testing → Closed testing →
   *Closed testing - Alpha* → Testers) and reply. The page links to the opt-in page,
   https://play.google.com/apps/testing/com.lmunck.qualk. A Google Group as the tester list would
   let testers add themselves instead.
3. Once the closed test is approved and 12 have opted in, the 14 days start. Then Dashboard →
   **Apply for production**, and the production release with managed publishing on. Make a
   fresh demo walk for that review if 6R42N has ended, and check the review account still
   exists.

**iPhone (submit by about 14 December, while the demo walk is open).**

4. App Store Connect → version 3.0.0 → **Add for Review** → **Submit for Review**. Everything
   it needs is in: build 7, the notes with 6R42N, the review account's user name and password,
   and the header. Every country says "Cannot Sell" until 3.0.0 is approved.
5. After approval: **Release This Version** (it is set to manual release). That puts the app back
   on sale, and TestFlight works again.

**Before each later submission,** check the review account is still under Authentication →
Users (a reviewer may delete it) and add it again with the same address and password if not.

**Afterwards.** Remove the demo walk 6R42N ([`review-notes.md`](review-notes.md) §3) and the test
walk 4C5A3 "Pocket mode demo".

## Found on 2026-12-08, checking against what the stores ask today

- **Play: Location permissions declaration**, new in 2026 for `ACCESS_FINE_LOCATION`. Filled in
  and saved ([`google-play.md`](google-play.md) §5).
- **Play: the foreground service form** now asks only for the use case and a video link.
- **Play: Google Play Games on PC** is on by default for games. Opted out on 2026-12-09.
- **Apple: two new age-rating questions** (*Shared location*, *Dating*), required at the next
  rating change and for every app by January 2027.
- **Apple: App Compliance** is a new page. Its medical device declaration is only for apps in
  Medical or Health & Fitness, or with "frequent" medical information, so not for QuizWalk. Its
  China items go away with China mainland (above).
- **Apple: the name "QuizWalk" is taken.** Saved as "QuizWalk: Walking Quiz".
- **Apple: the app shows "Cannot Sell"** in all 175 countries. Apple removed 2.0 in July 2025
  under its App Store Improvement process (no update in three years, too few downloads), and
  said an approved update restores it. 3.0.0 is that update. *Checked 2026-12-09* against the
  notice itself (App Review → Messages, 26 Apr 2025, guideline 4.0 Design): it removes apps that
  "no longer function as intended, don't follow current review guidelines, or are outdated",
  and asks for an update built with the latest Xcode. Build 7 was built with Xcode 27.1 and the
  iOS 27.1 SDK (its `Info.plist`); the app is new from the ground up and was tried end to end
  on an iPhone, the reviewer path included; and the current guidelines App Review checks for
  this app are covered: Sign in with Apple beside Google (4.8), account deletion with Apple
  token revocation (5.1.1(v)), reporting questions (1.2), a working review account and notes
  (2.1), App Privacy and the policy (5.1), and no personal data sent to an AI service (5.1.2(i);
  Gemini gets categories and Wikipedia text only). The download threshold cannot be fixed by an
  update, but the notice says approval restores the app.
- **Apple: TestFlight will not install 3.0.0** (2026-12-09). Build 7 is valid, in internal
  testing, and you are an accepted tester, yet TestFlight shows the old name "Qualk" and says
  "The requested app is not available or doesn't exist". **Cause confirmed:** Apple's removal
  notice says that once an app is removed, "TestFlight versions of the app will be unavailable
  for external and internal testing". It works again once 3.0.0 is approved. App Review does
  not use TestFlight. Until then, test on the iPhone with an ad hoc build
  (`npx eas-cli build --profile preview --platform ios`, install from the build's EAS page).
- **Apple: App Privacy** still had the 2020 answers and the old policy URL. Both replaced and
  published on 2026-12-08 ([`app-store.md`](app-store.md) §8).
- **Apple: the EU Digital Services Act status** is set: App Compliance says the developer
  declared itself a **non-trader** for this app ("Your decisions").
- **Apple: Apple Maps' logo and Legal link** sat under the sheets. PR #24 fixed that with a map
  margin, but on the simulator the margin also moved the map's centre: *Generate for me* opened
  with the Start below where the creator stands, and the monitor fitted its route too high. Now
  only the logo and the link are lifted, checked on the iOS 27 simulator (mismatch 7).
- **Play: three unused permissions** from Expo's template (`SYSTEM_ALERT_WINDOW`, read and
  write external storage) are blocked from versionCode 5 on (the store build since 2026-12-09).
  versionCode 4 still had them; they need no declaration ([`google-play.md`](google-play.md) §5).
- **Apple: builds need Xcode 26 and the iOS 26 SDK** (since 28 April 2026). EAS's current
  image has them.

## The steps

1. **Start the Play closed test now.** It is the longest wait: 12 testers for 14 days before a
   personal account can apply for production, and the clock runs only once they have opted in.
   Create the app as a **Game** ([`google-play.md`](google-play.md) §1), then follow
   `m2-m3-delivery.md` "What you need to do" step 7.
   *Under way.* The app was created on 2026-12-04 (`com.lmunck.qualk`), and 10 of the Play
   Console's 11 set-up tasks are done. The order from here: the bundle goes to **Internal
   testing** first, you install it from Play, the Android screenshots come from that copy, and
   the closed test opens once the store listing has its images (§2 of
   [`google-play.md`](google-play.md)). The 14 days have not started.
   *Internal testing done 2026-12-05:* release `2 (1.0.0)` installed from Play on your phone, and
   its maps and Google sign-in work.
   *Android screenshots done 2026-12-07:* five player shots from the Play preview build on an
   emulator ([`screenshots.md`](screenshots.md) §7).
   *Listing images done 2026-12-07:* the icon, feature graphic, eight screenshots and a video,
   saved as a draft. Left: the AI asset declaration and **Save** ([`google-play.md`](google-play.md)
   §2). Then open the closed test.
   *2026-12-08:* the listing is saved, and the closed track has its countries (all), the
   "Owner" tester list and the feedback address. Left: more testers, the 3.0.0 release, and
   **Send for review** ("What is left" above).
2. **Merge `final-pass` into `m2-m5`** (and `m2-m5` into `main` when you are ready). It holds
   the last app pieces the texts describe: the OpenStreetMap attribution, reroute on save in C4,
   the report tools and the accessibility fixes. The M4 screens, *Report question* included,
   were already on `m2-m5`. v1.0 ships with all of them (decision 14 below), so every text is
   pasted whole.
   Then **set up the report email** ([`review-notes.md`](review-notes.md) §5, 5 minutes).
   *Merges done:* `final-pass` and `m2-m5` are on `main` (#13, #14), and so are the Danish
   questions and the pin fixes (#15, 2026-12-02). *Report email set up 2026-12-08*
   ([`review-notes.md`](review-notes.md) §5).
3. **Finish the M5 account steps** in `m5-privacy-delivery.md` "What you need to do": the
   `privacy@qualk.dk` forward (the stores show it publicly), the nulkommafire.com line, and the
   Apple key for token revocation. Also the Google Maps Android key (spec §18), or Android shows
   a placeholder instead of maps.
   *Partly done:* `privacy@qualk.dk` receives mail (2026-12-04), and the Maps key is in EAS for
   every build profile. The nulkommafire.com line: not confirmed. *The Apple key is not in
   Firebase* (checked 2026-12-08).
4. **Deploy the backend from `m2-m5`** (functions, rules, indexes) and import the seed bank
   (`m4-backend-delivery.md` "What's left"). Store builds talk to the live project.
   *Done:* everything is deployed to `qualk-a173e`, last on 2026-12-01, with 10,531 English and
   2,831 Danish questions in the bank.
5. **Do the pocket-mode walk on both phones** (`m2-m3-delivery.md` step 3). The store texts
   promise "When In Use" only. If a phone forces one of spec §9's fallbacks, the Play
   declarations and review notes change, so know before submitting.
   *Done:* a walk on each phone worked as expected (your report, 2026-12-05;
   [`user-testing.md`](../user-testing.md) part 2).
6. **Create a review account.** *Changed 2026-12-09:* an email-and-password account made in
   Firebase (Authentication → Users → Add user), which the app opens with *Sign in with email*.
   A Google account did not work: Google's 2-step checks stop a reviewer signing in to it. Its
   details go into the two sign-in forms ([`review-notes.md`](review-notes.md) §1, §2.1), never
   into the repo.
   *Done for Play:* you typed the account into Play's Sign-in details on 2026-12-04. Apple's form
   comes with step 14.
7. **Reserve the name.** App Store Connect → the app → **App Information** → Name "QuizWalk".
   If it is taken, choose as in [`app-store.md`](app-store.md) §1 (decision below).
   *Done 2026-12-08:* "QuizWalk" was taken, so the App Store name is **QuizWalk: Walking Quiz**.
   Play shows "QuizWalk"; Play names need not be unique.
8. **Production builds** (EAS `production` profile) for both platforms. Send the iPhone one to
   TestFlight and the Android `.aab` to the closed test.
   *Android done:* 1.0.0 (versionCode 2), built and downloaded on 2026-12-05 to
   `docs/store/play/` (ignored by git), not uploaded yet. *iPhone:* not started.
   *2026-12-08:* the 3.0.0 Android build (versionCode 4) was started on EAS from
   `store-ready-3.0.0` (PR #24), with the Legal-link fix. The iPhone build needs your Apple ID
   for its signing credentials, so it is yours to start ("What is left").
   *2026-12-09:* the iPhone build 3.0.0 (5) was made on EAS from `main` at `00fa4d0`, signed
   through the App Store Connect API key (EAS made the App Store provisioning profile), uploaded
   with `xcrun altool` and attached to version 3.0.0. The Android `.aab` is not uploaded yet.
   *Later on 2026-12-09:* with *Sign in with email* (PR #29), from `main` at `eafaa75`: iPhone
   3.0.0 (6), uploaded the same way and attached in place of (5), and Android 3.0.0
   (versionCode 5), downloaded to `docs/store/play/qualk-3.0.0-5.aab`. versionCode 5 is the first
   without the three unused permissions.
9. **Check the Android bundle's permissions.** Play Console → **Test and release → App bundle
   explorer** → the build → **Permissions**. Expect fine and coarse location, the location
   foreground service, notifications, internet and a few ordinary ones (network state, vibrate,
   wake lock). If `ACCESS_BACKGROUND_LOCATION` or `AD_ID` appears, add it to
   `blockedPermissions` and build again ([`google-play.md`](google-play.md) §5).
   *Done before upload:* read from the bundle's manifest on 2026-12-05, with no
   `ACCESS_BACKGROUND_LOCATION` and no `AD_ID` ([`google-play.md`](google-play.md) §5).
10. **Add the Play signing key** where it is needed: SHA-1 into Firebase (Google sign-in), SHA-256
    into App Check and `hosting/.well-known/assetlinks.json` ([`google-play.md`](google-play.md) §6).
    *Done 2026-12-05:* Play's fingerprints are in Firebase, in the live `assetlinks.json` and in
    the Android API key's restriction, which the maps also use ([`google-play.md`](google-play.md) §6).
11. **Record the pocket-mode video** on the Android phone, and the same on the iPhone if you like
    ([`google-play.md`](google-play.md) §5).
    *Done 2026-12-08* on the Android emulator: [`videos/fgs-declaration.mp4`](videos/fgs-declaration.mp4),
    unlisted on YouTube at <https://youtu.be/LAAg8yppfPA>.
12. **Take the screenshots** and make the feature graphic ([`screenshots.md`](screenshots.md)).
    *Done 2026-12-07:* all nine iPhone screenshots and all eight Android ones, retaken against
    the live project, plus an App Preview and a Play promo video ([`videos.md`](videos.md)). The
    iPhone set and the preview are on App Store Connect version 3.0.0. The Android set, icon,
    feature graphic and video are in the Play listing draft.
13. **App Check:** callables first, then Firestore after a week (`m5-privacy-delivery.md`). Not
    required by either store, but planned before release (plan M5 row 2).
    *In monitor mode* (`ENFORCE_APP_CHECK=false` in `functions/.env`), not enforced.
14. **Fill in App Store Connect:** App Information, pricing, the version page, age rating,
    content rights and App Privacy ([`app-store.md`](app-store.md)). Also the **EU Digital
    Services Act trader status** (App Store Connect → **Business**), see "Your decisions".
    *Mostly done 2026-12-08:* App Information, the version page, the privacy policy URL, the age
    rating (13+) and App Privacy's data types ([`app-store.md`](app-store.md), top). The DSA
    status was already set (non-trader).
    *2026-12-09:* content rights (*Yes*), China mainland unticked and the build attached, through
    the App Store Connect API. Later that day the review notes and user name changed to the email
    review account and build 6 replaced 5, then build 7 replaced 6 (the Apple sign-in fix), and
    the review account's password went in. Nothing left before **Submit for Review**.
15. **Fill in the Play Console:** store listing, store settings and every App content card,
    including Data safety and the foreground service declaration ([`google-play.md`](google-play.md)).
    *Mostly done on 2026-12-04:* privacy policy, ads, app access (Sign-in details), content
    rating, target audience, Data safety, government, financial and health, the advertising ID,
    category and contact details, and the listing's texts. Left: the listing's images and
    screenshots, and the foreground service declaration.
    *Done 2026-12-08:* the listing, the new Location permissions declaration and the foreground
    service declaration (with the video link) are saved, waiting in Publishing overview.
16. **Make the demo walk** on the day you submit, and put its code and end date into the review
    texts ([`review-notes.md`](review-notes.md) §3).
    *Done 2026-12-09:* `6R42N`, open until Wed 16 Dec 2026 at 09:07, in both review texts.
17. **Submit.** App Store: attach the build, paste the review notes, **Manually release**, then
    **Add for Review**. Play: once the closed test has run 14 days, **Apply for production
    access**; when granted, create the production release and send it for review.
18. **After approval:** release, put the store badges on `qualk.dk` (spec §12), end and delete
    the demo walk.

## Code and spec mismatches

Found while writing these docs, against `m2-m5` at `7a3f61d`. Rows 1 to 4 were fixed on
`final-pass` (2026-11-28, `m5-release-delivery.md`). Rows 5 to 7 were settled on 2026-12-08:
5 by the App Store name, 6 and 7 in PR #24.

| # | What | Spec | Code | Effect on the stores |
|---|---|---|---|---|
| 1 | **Fixed.** M4 app merged; reroute on save added on `final-pass`. Was: **the M4 screens are not in the app**: *Generate for me* is hidden, and there is no *Swap*, *Suggest a question* or ***Report question*** | §3 C2, C5, G2, P4; §8 "Reports and blocking" | `app/src/app/create.tsx` ("hidden until M4"); no report code in `app/src` | Google Play's AI-generated content policy needs in-app reporting once AI questions reach players. Apple 1.2 expects a way to report user-generated content, and today there is none, also for creator-written questions. Ship with *Report question*, or expect Apple to ask |
| 2 | **Fixed.** Shown over the map in C2 and C4, and in Settings → About → *Map data*. Was: **no OpenStreetMap / openrouteservice attribution** in the app | §10: "shown in C4 and in Settings" | Settings' About has none; nothing in `app/src` | Needed by the ODbL as soon as routes or place names from OSM are shown (M4). The content-rights answer assumes it |
| 3 | **Fixed.** `review-bank.ts list-reports`, `close-reports` and `remove-walk`; every report is logged for an email alert (`review-notes.md` §5). Was: **reports on creator-written questions are only logged** | §8: review is "a script or the Firestore console" | `functions/src/reports.ts`: "Creator-written ones are only logged"; the report is kept in `questionReports` | The review notes say we review reports. Nothing tells you when one arrives: check `questionReports` in the Firestore console regularly, or set a Cloud Logging alert on "Report on a creator-written question" |
| 4 | **Fixed.** One line on the privacy page and in §13. Was: **the creator's location is used for pins** | §13: "Location is only collected during an active walk" | `app/src/location/places.ts`: the Start pin and *Add stop here* use the phone's location | Declared in both privacy forms. The privacy page and §13 could say so in one line: "When you build a walk, the app can place the Start pin and stops at your location." |
| 5 | **Settled.** The App Store name is "QuizWalk: Walking Quiz", which keeps the app's name. Was: **the store name may not match the app's name** | §1: "QuizWalk" preferred, "Qualk" fallback | `app.config.ts` `name: 'QuizWalk'`, and "QuizWalk" all through the copy | If the store name becomes "Qualk", the home screen and screens still say QuizWalk (Apple 2.3.8) |
| 6 | **Fixed** in PR #24: "…also with the phone in your pocket". Was: **P1's location card does not mention the pocket** | §9 pocket mode | P1: "Each question opens when you reach its stop…" | Not wrong, but adding "…also with the phone in your pocket, after Start walk" would make the background use plain to both reviewers before the system prompt |
| 7 | **Fixed** in PR #24, corrected on 2026-12-08: on iOS each map lifts Apple Maps' logo and Legal link above its sheet (`appleLogoInsets`, `legalLabelInsets` in `QMap`), checked on the iOS 27 simulator in C2 and C7. PR #24's `mapPadding` also moved the map's centre, which put C2's Start away from the creator. Needs the 3.0.0 iPhone build. Was: **Apple Maps' "Legal" link is covered** by the sheets in C2, C4, C7 and P3 | Not in the spec; Apple's map terms | No `mapPadding` anywhere in `app/src` | App Review can reject an app that hides the map's legal link. Fix with each map's `mapPadding`, then a new iPhone build |

## Decisions made for you, and why

1. **British spelling in all store copy.** The app and spec are British, and the first market is
   Denmark and Europe. The App Store record's primary language stays English (U.S.), as it was
   from 2020: one localisation serves every country either way ([`app-store.md`](app-store.md)).
2. **Games → Trivia** on both stores (App Store subcategories Trivia and Family, secondary
   Travel). It is a quiz game; Family fits walks for families and classes and is not the Kids
   category.
3. **All App Store countries except China mainland**, which needs an ICP filing, a security
   assessment and an AI-content filing ([`app-store.md`](app-store.md) §9).
4. **Free**, and **Manually release** on the App Store, so you pick the day.
5. **Name fallback order:** "QuizWalk", then "QuizWalk: Walking Quiz", then "Qualk" with the
   app renamed to match. Keeps the store and home-screen names alike.
6. **Support URL is the privacy page**, as `m5-privacy-delivery.md` decided: it is the only page
   with a contact address. **`privacy@qualk.dk` is also the public contact on Play**, so one
   address reaches you.
7. **Privacy forms are cautious:** everything is declared as linked to the user (records are
   filed under a user ID); push tokens count as Device ID; distance walked is a game score, not
   fitness data; Firebase's anonymous "user agent" and the OS geocoder are not declared. Reasons
   in [`app-store.md`](app-store.md) §8 and [`google-play.md`](google-play.md) §4.
8. **Alcohol references are declared** (*Infrequent* on Apple, "references" on Play) because a
   few *Expert* bank questions are about drinks. Expect 13+ on the App Store. Blocking them in
   the bank would allow a lower rating.
9. **Play target audience 16–17 and 18+.** Not aimed at children (spec §13), out of the Families
   policy, and above every EU country's GDPR age of consent.
10. **Foreground service use case "Navigation"**; no background location declaration, because the
    bundle has no `ACCESS_BACKGROUND_LOCATION`.
11. **An email review account, not a Google one** (2026-12-09). Google's 2-step checks block a
    shared Google account, and both stores want a login that works every time. *Sign in with
    email* opens only accounts made in the Firebase console: no sign-up, no reset, no email check.
12. **The demo walk is opened *This week* on submission day, in the app.** It lasts 7 days, and
    afterwards the code still shows results, so a slow review never meets a dead code. The seed
    script is the alternative.
13. **Screenshots are captioned on a plain canvas** in the app's colours, 1320 × 2868 and
    1080 × 1920, so one design serves both stores and Android's tall screens fit Play's 2:1 rule.
14. **v1.0 ships with the M4 screens** (made on `final-pass`, 2026-11-28). They are built,
    tested and merged, and *Report question* is what Apple 1.2 and Play's AI-generated content
    policy ask for. Leaving them out would mean rewriting every text and the review notes.

## Your decisions

- **EU trader status (App Store Connect → Business → Digital Services Act).** *Settled:* the
  app's App Compliance page says you declared yourself a **non-trader** for this app (2026-12-08).
  That fits a free app with no ads or purchases, run outside a business. Apple will not show the
  app in EU storefronts without a status. If NulKommaFire ever runs QuizWalk as a business,
  change it there: Apple then publishes its address, phone and email on the EU listing.
- **The demo walk's questions**: yours to write (in the app), or the seed script's.
