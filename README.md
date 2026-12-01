# Demolition-Game

## Playable Prototype Demolition Game

**Plunger Yard** is a side-on arcade physics game with two playable buildings. Select **Wafer Tower** for a vertical block collapse or **Little Red Barn** for a tumbling roof. Clear the yard, fit up to two arrow tokens, push the plunger, and watch where the toy pieces land. The intact barn has seven sections. At launch, both doors split in two and the roof splits in three, giving eleven independently simulated barn pieces.

## Play on Windows

To play locally, open PowerShell in the project folder.

```powershell
python .\serve.py
```

Open [Wafer Tower](http://localhost:8765/?yard=tower) or [the barn](http://localhost:8765/) in a browser on the same PC. If the game is already running, open the link directly. The launcher uses Python 3 and its standard library. It binds to the loopback interface, serves files from this project folder, and disables caching for local iteration. Ctrl+C stops a server you launched in the terminal.

## Phone play and hosting

[Play Plunger Yard](https://demolition.hypermanx.com/) or [start with Wafer Tower](https://demolition.hypermanx.com/?yard=tower) in Safari. Sign in with the authorized Google account at the Cloudflare Access prompt. To put the game on the Home Screen, use Safari’s Share menu and choose **Add to Home Screen**. The app needs a connection when opening or refreshing it. Vercel validates the Cloudflare-signed application token for every game request using the project settings `CF_ACCESS_ISSUER`, `CF_ACCESS_AUDIENCE`, and `CF_ACCESS_EMAIL`. The Vercel build copies the game assets into `dist` with `node build.mjs`.

## Controls

- Use the building title dropdown to switch yards. Each yard remembers its current setup while the page stays open.
- Tap or click **Crate** or **Hay bale** on the board or the setup bench to clear it.
- Tap an arrow socket or its bench button to fit a token. To move a token, tap its occupied socket and then an empty one. To take it back, choose **Remove** and tap its socket.
- **Hit the plunger** starts a short countdown. **Skip countdown** launches immediately. There is no prep time limit.
- **Replay** plays the recorded tumble. Switch the speed button between 1× and ½×. **Replay from start** rewinds playback. **Try again** brings back the exact fitted tokens and cleared props from just before the launch. **Full reset** restores the untouched setup for the selected building.
- **Sound** and **Reduce shake** are independent preferences. The latter starts from the device’s reduced-motion setting. The bench buttons, including all three sockets, support Tab and Enter or Space.

## Play the eight-story tower

The tower uses 21 durable blue floor tiles and 21 striped golden window blocks called wafers. Neighboring tiles clip together into floors. A wafer accumulates damage while it is squeezed between bodies. Its folds flatten, its glass cracks, and it breaks into two smaller collision bodies. The tiles keep falling and settle among the fragments.

Start with **Full reset**, leave both yard props in place, and fit a single token.

| Token | What to watch | Floors down | Wafers crushed | Total |
| --- | --- | ---: | ---: | ---: |
| Tuck | Follow the W on the crown. It drops almost straight down onto the layered pile. | 8 of 8 | 20 of 21 | **1,400** |
| Pop | The crown tumbles to the far side of the neighbor’s fence. | 8 of 8 | 13 of 21 | **1,100** |

For Tuck, eight floors earn 800 base points. Clean Drop adds 300, No Spill adds 200, and Spare Token adds 100. Pop earns the same base and Clean Drop. Its crown crosses the line, which costs both remaining bonuses. A floor counts once when at least half its original tile area descends past its drop threshold. The live wafer counter measures material breaks and awards no extra points.

Choose **Replay** and switch to half speed to follow an individual piece. **Try again** restores the prepared tower. Tap Tuck and then Pop to move the same token before the next launch.

Earlier prototype footage: [Watch the vertical collapse](evidence/tower-drop.webm) · [Settled pile and score](evidence/tower-vertical-pile.png) · [Narrow touch layout](evidence/tower-mobile-prep.png) · [Crown spill](evidence/tower-mobile-spill.png)

## Reproduce the two barn outcomes

Use **Full reset** and clear **Crate** and **Hay bale**. Leave one of the two tokens unused.

| Fit this token | Sections down | Clean Drop | No Spill | Spare Token | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tuck ↓ | 7 of 7, 700 base | +300 | +200 | +100 | **1,300** |
| Pop ↗ | 5 of 7, 500 base | +300 | 0 | 0 | **800** |

To go from one run to the other, choose **Try again**, tap the fitted token, tap the other socket, then hit the plunger. In the Pop run the roof turns over, crosses the neighbor’s fence, and comes to rest across it.

A hard ground hit turns a split door panel into a low, permanent pile. Wafer chips can also bed into the ground when another piece presses down on them. The result reports how many deposits landed in the zone. Embedded sections retain their landing credit and earlier spills on the replay tape.

Each of the seven original sections is worth 100 points. A split section counts once when at least half of its area has dropped or toppled near the ground. Clean Drop needs five of seven pieces down. No Spill requires at least one piece down and every roof and wall fragment inside the drop zone for the entire fall. Spare Token requires both awards and an unused token. The occasional Lucky Landing callout carries zero extra points.

## Verification

- The two setups were played through the local browser entry point on a 1440 × 900 desktop viewport and a 375 × 667 simulated touch viewport.
- Replaying at either speed sampled saved poses without calling the simulation or scoring functions. Try Again restored the original prep controls and canvas pixels. Full reset also matched the untouched scene.
- On the tower, the desktop mouse run used Tuck and half-speed replay. A 375 × 667 simulated touch run used Pop and full-speed replay. Recorded final piles and restored setup images matched in the same browser rasterization mode.
- The simulation tests include a lightly supported wafer that survives and a taller stack that crushes under gravity alone. They compare every recorded pose, wear value and body membership to the live Tuck run.
- The tower is assembled from rows of reusable modules. The eight-story arrangement is playable and the weight tests also exercise smaller stacks.
- Physical iPhone or Android behavior, speaker output, full skyscraper-scale performance and unprompted Replay use by a first-time player remain unverified.

The optional core checks need a modern Node installation (tested with Node 24). Run the tests from the same folder.

```powershell
node --test .\test\core.mjs .\test\tower.mjs
```

Arcade build: [Barn rubble](evidence/arcade-barn.png) · [Tower rubble](evidence/arcade-tower.png)

Earlier prototype footage: [Desktop prep](evidence/desktop-prep.png) · [Clean drop](evidence/desktop-clean-drop.png) · [Phone prep](evidence/mobile-prep.png) · [Roof spill](evidence/mobile-roof-spill.png) · [Short gameplay recording](evidence/roof-spill.webm)

## Implementation

- `tower.js` defines the floor layout, toy materials, breakable clips and compaction rule. `buildTower(rows)` takes one tile count per story, bottom first. Contacts carry weight to supporting pieces, and impacts can add wear. A compressed wafer produces two smaller bodies with its combined mass and inherited motion.
- `run.js` tracks which bodies exist on each frame, along with their poses, compaction and impact events. Slow motion uses the same recorded break frames.
- `fracture.js` defines the matching jagged seams, local artwork coordinates and convex contact outlines of the door and roof fragments. Damage starts only on launch. Scorch, holes and chipped paint travel with each fragment and replay at its recorded pose.
- `physics.js` owns the fictional board, convex body geometry, contacts, friction, and fixed simulation steps. The three socket actions give the toys their initial motion. Collisions and gravity determine the rest of the tumble.
- `art.js`, `sound.js`, and `main.js` draw the scene, synthesize optional audio, and connect touch, mouse, and keyboard controls. The materials, labels, and trim move with the bodies.
