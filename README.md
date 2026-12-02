# Demolition-Game

## Playable Prototype Demolition Game

**Plunger Yard** is a side-on arcade physics game with three playable buildings. Choose **Switchback Arcade** for a wide five-floor marquee, **Wafer Tower** for a vertical block collapse or **Little Red Barn** for a tumbling roof. The tower opens in Patchboard mode. The barn and arcade open with Classic sockets. The setup bench lets you switch modes on any building. Push the plunger and follow the spark to the first beat. The intact barn has seven sections. At launch, the barn separates into eight siding pieces, five roof and gable pieces, and four frame members. Each sheet can tip away from the camera and land on its edge.

## Play on Windows

To play locally, open PowerShell in the project folder.

```powershell
python .\serve.py
```

Open [Wafer Tower](http://localhost:8765/?yard=tower) or [the barn](http://localhost:8765/) in a browser on the same PC. If the game is already running, open the link directly. The launcher uses Python 3 and its standard library. It binds to the loopback interface, serves files from this project folder, and disables caching for local iteration. Ctrl+C stops a server you launched in the terminal.

## Phone play and hosting

[Play Plunger Yard](https://demolition.hypermanx.com/) or [start with Wafer Tower](https://demolition.hypermanx.com/?yard=tower) in Safari. Sign in with the authorized Google account at the Cloudflare Access prompt. To put the game on the Home Screen, use Safari’s Share menu and choose **Add to Home Screen**. The app needs a connection when opening or refreshing it. Vercel validates the Cloudflare-signed application token for every game request using the project settings `CF_ACCESS_ISSUER`, `CF_ACCESS_AUDIENCE`, and `CF_ACCESS_EMAIL`. The Vercel build copies the game assets into `dist` with `node build.mjs`.

## Patchboard controls

Tap the tower or its matching 12-button grid to fit a token. Tap a fitted token to edit it, **Move token** to relocate it, or **New token** to choose settings for the next one. **Zoom in** enlarges the socket grid. The tower has six tokens, the arcade five, and the barn three.

An **Arrow** pushes pieces bearing the socket’s symbol in one of eight directions. Each piece also carries a letter. When the socket letter matches, the piece gets an extra arcade kick. **Pop** bounces matching pieces at level 1, 2 or 3. **Pixel Split** scatters matching window blocks into chips in the stacked yards and spins matching pieces in the barn.

Open **Signal box** to choose a dock and tap numbered pegs in the order the spark should visit them. Each dock marks one peg with ×. A route that touches it mutes Echo. Assign each fitted token to Lead or Echo. **Together** plays a lane as a chord. **Ripple** starts in fitting order. Select a fitted token and use **Play earlier** or **Play later** to change that order. Echo follows the end of Lead by the selected gap. Try Again restores the fitted tokens, settings, box and route.

[Play the tower](https://demolition.hypermanx.com/?yard=tower) · [Watch a routed run](evidence/patchboard-run.mp4) · [Portrait phone layout](evidence/patchboard-portrait.png) · [Zoomed placement](evidence/patchboard-inspect.png)

## Classic socket controls

- Use the building title dropdown to switch yards. Each yard remembers its current setup while the page stays open.
- Choose **Inspect** for a close-up. Tap a cover to lift it, then tap the exposed arrow to fit its token. The three bench buttons do the same thing. **Wide view** shows the whole building again.
- Each Small token costs one pip. The barn and tower have two pips, and the arcade has three. One Jumbo uses the whole tray. **Flip arrows** mirrors the sideways motion. Tap a fitted token, then another open socket to move it. **Remove** returns a fitted token to the tray.
- Choose **Together**, **Quick echo**, or **Late echo**. With an echo the first token you fit opens the tumble. Each remaining token plays its move on the next beat while pieces are falling.
- **Hit the plunger** sends a spark along the fuse. Choose **Skip fuse** to jump straight to the release.
- **Replay** plays the recorded fall, comic bursts, and rubble at 1× or ½×. **Try again** restores your open panels, zoom, tokens, size, arrows and rhythm. **Full reset** starts the selected yard fresh.
- **Sound** and **Reduce shake** are independent preferences. The latter starts from the device’s reduced-motion setting. The bench buttons, including all three sockets, support Tab and Enter or Space.

## Play Switchback Arcade

The stepped arcade has five floors, 28 breakable cabinet and window bays, and 28 strips of illuminated trim. Each letter of the ARCADE sign falls with its own bay. Choose Small and Quick echo. Tap Tuck twice, Sweep twice, then Pop twice. Hit the plunger. In the tested run all five floors came down inside the zone, earning 1,350 points including the 200-point Three-beat Encore. Together plays the same three moves at once. Late echo leaves a longer gap between moves.

The fuse hisses and spits as the spark travels to the first socket. Falling pieces drive a rumble that dies away as the pile settles. Wood clacks, the gable glass tinkles and the straw caught in the barn door brushes the ground. The tower mixes steel ringing against other pieces with concrete knocks and glass grit. Replays use the saved contacts and motion at the selected viewing speed.

[Play Switchback Arcade](https://demolition.hypermanx.com/?yard=arcade) · [Compare the three game mixes](evidence/yard-soundcheck.mp4) · [Narrow touch layout](evidence/switchback-mobile.png)

## Play the eight-story tower

The tower uses 21 blue floor tiles and 21 golden window blocks. The windows hold their shape as cracks spread. A broken window releases three angular pieces. A floor tile that chips against the rubble leaves a deposit and two loose fragments. The pile gains a collision surface as it grows, so later pieces can bounce, slide or lodge on top.

[Watch the tower crumble](evidence/tower-fragmentation.webm) · [Lower floors breaking](evidence/tower-fragmentation.png) · [Settled tower pile](evidence/tower-settled.png)

Select **Classic sockets** and choose **Full reset**. Tap the named panel twice to lift it and fit a single Small token.

| Token | What to watch | Floors down | Low Pile | Total |
| --- | --- | ---: | ---: | ---: |
| Tuck | Follow the W on the crown. The floors break underneath it and the crown drops into the rubble. | 8 of 8 | +150 | **1,550** |
| Pop | The crown tumbles to the far side of the neighbor's fence. | 8 of 8 | 0 | **1,100** |

For Tuck, eight floors earn 800 base points. Clean Drop adds 300, No Spill adds 200, Spare Token adds 100, and Low Pile adds 150 for a clean, in-zone pile at or below 55% of the tower's starting height. Pop earns the same base and Clean Drop. Its crown crosses the line. A floor counts once when at least half its original tile area descends past its drop threshold. The live wafer counter measures material breaks and awards no extra points.

Choose **Replay** and switch to half speed to follow an individual piece. **Try again** restores the prepared tower. Tap the fitted Tuck, then tap Pop twice to lift its panel and move the same token.

Earlier prototype footage: [Watch the vertical collapse](evidence/tower-drop.webm) · [Settled pile and score](evidence/tower-vertical-pile.png) · [Narrow touch layout](evidence/tower-mobile-prep.png) · [Crown spill](evidence/tower-mobile-spill.png)

## Reproduce the two barn outcomes

Use **Full reset**. Keep the default Small size. Tap the named panel twice and hit the plunger. Both runs leave one pip unused.

| Token | Sections down | Clean Drop | No Spill | Spare Token | Low Pile | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Tuck | 7 of 7, 700 base | +300 | +200 | +100 | +150 | **1,450** |
| Pop | 7 of 7, 700 base | +300 | 0 | 0 | 0 | **1,000** |

[Watch the siding and gable land](evidence/barn-fragmentation.webm) · [Panels in flight](evidence/barn-fragmentation.png) · [Settled barn boards](evidence/barn-settled.png)

To go from one run to the other, choose **Try again**, tap the fitted token, lift the other cover, tap the exposed socket, then hit the plunger. In the Pop run the roof turns over, crosses the neighbor’s fence, and comes to rest across it.

Some thin siding strips splinter into the mat on contact. Other boards stay solid and support the next piece. Tower chips can lodge in the rubble when struck or pressed. The result reports how many deposits landed in the zone. Embedded sections retain their landing credit and earlier spills on the replay tape.

Each of the seven original sections is worth 100 points. A split section counts once when at least half of its area has dropped or toppled near the ground. Clean Drop needs five of seven pieces down. No Spill requires at least one piece down and every roof and wall fragment inside the drop zone for the entire fall. Spare Token requires both awards and an unused token. The occasional Lucky Landing callout carries zero extra points.

## Try a two-beat combo

Open **Wafer Tower**, choose **Full reset**, then fit Small **Sweep** followed by Small **Pop**. Choose **Late echo** and **Flip arrows**, then hit the plunger. Look for ZAP! as the tower starts moving and BOOM! when Pop joins in. The tested combo earned 1,450 points with Low Pile. Replay at half speed to watch the second move reach tiles already in motion.

[Watch the phone-size gameplay clip](evidence/fuse-chain.webm) · [Inspect the lower panels](evidence/inspect-panels.png) · [Follow the fuse](evidence/spark-fuse.png) · [The second beat](evidence/comic-echo.png)

## Comic bursts and sound

The white cloud is centered on the fitted socket. By default each burst animates for 500 ms, holds its final frame for 500 ms, then disappears. The yellow star opens, red rays spread behind it, white puffs fly out, and the caption shakes into place. Stars and lightning close the burst. Tuck, Sweep and Pop show BAM!, ZAP! and POW! on the first beat. An echo shows BOOM! and Jumbo gets KA-BOOM! with a deeper note. Reduce shake steadies the lettering. Replay follows the recorded timing.

Open **Boom tuning** below the setup or score panel. **Total on screen** includes the animation and its hold. **Burst playback speed** adjusts the animation from 0.5× to 2×. The readout shows the resulting milliseconds for each part. **Preview boom** auditions the first fitted socket, or a Jumbo Tuck if the tray is empty. The browser remembers your timing. After a run, change the settings and hit **Replay** to compare the same drop. **Reset timing** restores 1,000 ms at 1×.

[Phone timing controls](evidence/boom-tuning.png) · [Earlier game-audio demo](evidence/comic-booms.mp4)

## Verification

- The fuse, panel controls, echo, half-speed replay, retry and reset were also exercised in Chromium at 1366 × 850 with mouse input and 375 × 667 with emulated touch. The release and echo correspond to recorded simulation frames.
- The two setups were played through the local browser entry point on a 1440 × 900 desktop viewport and a 375 × 667 simulated touch viewport.
- Replaying at either speed sampled saved poses without calling the simulation or scoring functions. Try Again restored the original prep controls and canvas pixels. Full reset also matched the untouched scene.
- On the tower, the desktop mouse run used Tuck and half-speed replay. A 375 × 667 simulated touch run used Pop and full-speed replay. Recorded final piles and restored setup images matched in the same browser rasterization mode.
- The simulation tests include a lightly supported wafer that survives and a taller stack that crushes under gravity alone. They compare every recorded pose, wear value and body membership to the live Tuck run.
- The tower is assembled from rows of reusable modules. The eight-story arrangement is playable and the weight tests also exercise smaller stacks.
- Physical iPhone or Android behavior, speaker output, full skyscraper-scale performance and unprompted Replay use by a first-time player remain unverified.

The optional core checks need a modern Node installation (tested with Node 24). Run the tests from the same folder.

```powershell
node --test .\test\core.mjs .\test\tower.mjs .\test\arcade.mjs
```

Arcade build: [Barn rubble](evidence/arcade-barn.png) · [Tower rubble](evidence/arcade-tower.png)

Earlier prototype footage: [Desktop prep](evidence/desktop-prep.png) · [Clean drop](evidence/desktop-clean-drop.png) · [Phone prep](evidence/mobile-prep.png) · [Roof spill](evidence/mobile-roof-spill.png) · [Short gameplay recording](evidence/roof-spill.webm)

## Implementation

- `tower.js` defines the floor layout, toy materials, breakable clips and compaction rule. `buildTower(rows)` takes one tile count per story, bottom first. Contacts carry weight to supporting pieces, and impacts can add wear. A failing window produces three angular collision bodies with inherited motion. A floor tile can split at the growing rubble bed.
- `run.js` tracks which bodies exist on each frame, along with panel pitch, material wear, rubble and impact events. Slow motion uses the same recorded break frames.
- `fracture.js` defines the matching jagged seams, local artwork coordinates and convex contact outlines of the door and roof fragments. Damage starts only on launch. Scorch, holes and chipped paint travel with each fragment and replay at its recorded pose.
- `physics.js` owns the fictional board, convex body geometry, contacts, friction, and fixed simulation steps. The opening move sets the toys in motion. The fitted moves can follow on successive game beats. Gravity, contacts and friction drive the tumble between moves.
- `art.js`, `sound.js`, `foley.js`, and `main.js` draw the scene, synthesize optional audio, and connect touch, mouse, and keyboard controls. The materials, labels, and trim move with the bodies.
