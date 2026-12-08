# Store videos

2026-12-07 · for version 3.0.0

Two store videos, both silent and with the same captions as the screenshots
([`screenshots.md`](screenshots.md) §3), and one uncaptioned recording for Play's
foreground service declaration:

| Store | File | Size, length | Where it is |
|---|---|---|---|
| App Store | [`videos/app-preview.mp4`](videos/app-preview.mp4) | 886 × 1920, 28.4 s, 30 fps | Uploaded to version 3.0.0, en-US, iPhone 6.9-inch, as a 10 Mbit/s copy (below). Poster frame 00:00:05:00 |
| Google Play | [`videos/play-promo.mp4`](videos/play-promo.mp4) | 1920 × 1080, 30.5 s, 30 fps | Unlisted on YouTube: <https://youtu.be/PfOfA3YsR5I>, "Not made for kids". In the Play listing's *Video* field |
| Google Play, foreground service declaration | [`videos/fgs-declaration.mp4`](videos/fgs-declaration.mp4) | 1080 × 2400, 3:00, 30 fps | Unlisted on YouTube: <https://youtu.be/LAAg8yppfPA>, "Not made for kids". In the foreground service declaration's *Video link*, not the listing ([`google-play.md`](google-play.md) §5) |

## What they show

Both follow the screenshot order: walk to a stop, answer, see the result, the podium, then
*Generate for me*. Each part has its caption card on the left (Play) or above (App Store).

- **App Preview:** an iPhone player (Harbour Hawks) walking walk 99TTF "Nyhavn to Amalienborg"
  to stop 2 at 2× speed, the H.C. Andersen question, "Right! +13", the final podium, then the
  creator's *Generate for me* drawing a loop and its "Refresh".
- **Play promo:** the same on Android (Nimble Herons on walk P5QEH "Quiz walk from Nyhavn 41"
  for the walk and the question, a fresh recording for the answer), the creator's podium for
  99TTF, and *Generate for me* on Android.

**Left out on purpose:** the join screen and the interim results screen, because both show
the creator's full Google name. The final podium only shows team names.

## Apple's rules, and how the file meets them

- 886 × 1920 portrait for the 6.9-inch slot; smaller iPhones get it scaled down.
- 15–30 s, at most 30 fps.
- H.264 High Profile, level 4.0 or lower, about 10–12 Mbit/s.
- Stereo AAC at 256 kbit/s, 44.1 or 48 kHz. Ours is a silent track.
- At most 500 MB.
- It must be footage of the app. Captions over it are allowed.

The master in the repo is variable bitrate (about 1.2 Mbit/s, since the UI is mostly still).
App Store Connect took a constant 10 Mbit/s copy:

```bash
ffmpeg -i docs/store/videos/app-preview.mp4 -c:v libx264 -profile:v high -level:v 4.0 -preset slow \
  -b:v 10M -minrate 10M -maxrate 10M -bufsize 10M -x264-params "nal-hrd=cbr:force-cfr=1" -r 30 \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -c:a aac -b:a 256k -ar 48000 -ac 2 -movflags +faststart qualk-app-preview.mp4
```

## How to make them again

**Footage.**
- **iPhone:** record with `xcrun simctl io <udid> recordVideo --codec=h264 --force hero.mov`,
  then stop it with Ctrl-C (or `kill -INT`). The players moved with `xcrun simctl location`.
- **Android:** record with `adb shell screenrecord --bit-rate 12000000 /sdcard/r1.mp4`, then
  stop it with `adb shell pkill -INT screenrecord` and copy it with `adb pull`. Start it with
  `nohup … &!` from zsh, or it dies with the shell. The players moved with
  `adb emu geo fix <lng> <lat>` in 10 m steps.

Both recorders write a frame only when the screen changes. Convert to a steady 30 fps before
cutting, or the cut times drift:

```bash
ffmpeg -i hero.mov -vf "fps=30,scale=708:1538:flags=lanczos,format=yuv420p" -c:v libx264 -crf 12 hp.mp4
```

**Caption cards.** [`scripts/preview-card.swift`](../../scripts/preview-card.swift) draws a
transparent PNG with the caption and a rounded hole for the footage:

```bash
swiftc -O scripts/preview-card.swift -o /tmp/card
/tmp/card c1.png 886 1920 89 335 708 1538 "Walk to each stop" "The map shows the way"   # App Preview
/tmp/card p1.png 1920 1080 1228 69 424 942 "Walk to each stop" "The map shows the way"  # Play promo
```

The footage rectangle is 708 × 1538 at (89, 335) on the App Preview, and 424 × 942 at
(1228, 69) on the Play promo.

**Putting it together.** In one `ffmpeg -filter_complex`:
1. `trim` each part and `concat` them. Speed a part up with `setpts=(PTS-STARTPTS)/2`.
2. `pad` to the full size in `#F4F6F1`.
3. `overlay` each card with an `enable='gte(t,A)*lt(t,B)'` range.
4. Add a silent `anullsrc` track.

Do the overlay in `gbrp` with BT.709 in and out, or the colours shift. The App Preview's parts,
in seconds of the 30 fps intermediates:

| Part | Source | Cut | Card from |
|---|---|---|---|
| Walk (2×) | iPhone player | 10–24 | 0 s, "Walk to each stop" |
| Arrive, question | iPhone player | 24–25.5, 30.6–36.3 | 9.4 s, "Answer when you get there" |
| Answer | iPhone player | 36.3–40.3 | 14.4 s, "See if you got it right" |
| Podium | iPhone player | 126–131 | 18.2 s, "See who comes out on top" |
| Generate | iPhone creator | 3.8–5.2, 8.8–12.6 | 23.2 s, "Zoom the map, get a walk" |

The Play promo is built the same way. Its cards switch at 8.47, 13.77, 18.37 and 22.97 s, and
it is encoded with `-crf 16` (YouTube re-encodes anyway).
