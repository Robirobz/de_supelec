---
title: Football: saves, slides and falls that look like the real thing
status: in-progress
priority: P1
domain: graphics
gpu: no
assignee: Robirobz
files: client/football/gestures.js, client/football/stage.js, client/football/floor.js, client/football/effects.js, crates/football/src/play.rs, crates/football/src/tests.rs, client/football/match.wasm, tools/check/scenarios.mjs
---

Asked by Justin, a collaborator, on 2026-12-30, after playing: « Le goal bug dès qu'il fait un arrêt. Quand les joueurs font un tacle ils ne sont plus visibles près du sol. » Robin's agent has it.

## What the player will see

A goalkeeper who dives, lands with the ball, gets up and throws it. A slide where one sees a whole player on the ground, from every side. Nobody who sinks into the floor, floats above it or changes pose in one frame.

## Done when

- **Both faults are reproduced first**, on what is online and on `dev`, and the task says how. A repair of something one has not seen is a guess.
- After a save, the dive goes to its end with the ball in the hands, then the goalkeeper gets up. No frame where the body or the ball jumps: a test in `crates/football` plays a save and measures it.
- During a slide, a fall and a dive, the whole body stays in the picture: no foot, leg or hip under the floor, and none that hangs in the air. A scenario of `npm run check` puts each gesture in front of the camera and fails if a body goes below the floor.
- A dive has arms that go to the ball, not a stiff cross. A slide rests on a hip and a hand, one leg in front. A fall ends on the ground, not on the tips of the feet and the hands.
- The rules stay fair: how often the goalkeeper stops a shot, and how long a slide costs, change only on purpose, with the figures before and after.
- `npm run football` was run and the file committed. The budgets of a phone hold.

## Take the time to do it well

- Look at every gesture from close by, from the front, the side and the back, at its beginning, its middle and its end. Open the pictures and look at them before you write that it works.
- Then play a whole match on an emulated phone, 844x390, with the network delay of `npm run playtest`: many faults only show there. Two players, both screens.
- Try the three qualities: the fault of the slides may be in one of them only.
- Another agent than the one who wrote it judges it, as in `docs/LOOP.md`, and tries to break it.
- Say plainly what could not be checked. A real phone has to confirm it.

## Where it stands

Done, to be judged and merged. A real phone has to confirm it.

- **The goalkeeper, reproduced** online and on `dev` by the new test of `crates/football`: in the step where the ball is caught, it jumps by 0.68 m to the chest, and the dive is over. Now the dive goes to its end: the ball stays in the hands, they land with it (0.6 s), get up (0.75 to 1.2 s), then throw it. Nobody can take it meanwhile. A dive lasts 1.2 s instead of 0.95.
- **As fair as before**, over 1,500 matches of the computer against itself: 47.8% of the shots saved before and after, 4.31 then 4.34 goals a match. Alone at 7 metres, 3,000 times: 68.0% of goals before and after. The rules and the length of a slide did not change.
- **The slides** were put before the camera of the version online and of `dev`, in low, medium and high quality, in the middle and in a corner: nobody is cut away. Two things hid them. The legs went away from the camera under a body leaning back on nothing. And what is painted on the floor (the lines, the shadows, the ring of the player) was pulled towards the eye so much that it was drawn over everything lower than 4 cm, 8 cm when the picture of a phone is at half its size: it no longer is.
- **The poses** are in `client/football/gestures.js`: a few poses at given times for each gesture, around the hips. The height is not written: it comes from the lowest point of the skin, so a new pose cannot sink or float. The arms of a goalkeeper follow the ball.
- **`npm run check -- --only scenarios:gestures`** plays each gesture before the camera with several bodies and measures every vertex in every frame: at most 2.5 cm under the floor (1.2 measured), nothing that hangs, the hips low when lying, the hands on the ball, no joint that jumps. The code of before fails it.

- **Judged by another agent**: 4 of 5 for the pleasure, what one can read, the picture, the fluidity and the stability. It found two ways of getting up that nothing carried; both now go through a knee, or the hands and knees, and the pictures were looked at again. Its refusal is about `overdue`, which fails the same way on `dev`: a body asked for while the network is cut leaves a warning in the console. `newcomer` fails now and then on `dev` too.
- **Two people played** with the delay of the network, about a minute of three matches, 2-0, 1-0 and 1-0, the same on both screens. The last one showed an arm 6 cm under the floor at 13 frames a second: repaired, and `gestures` now plays at that pace too. Not checked: a real phone, the sound, the feel.

![The gestures now](img/football-gestures-after.webp)

## What was found first

Found on 2026-12-30 by reading the code and by putting ten players in each gesture, in medium quality, on an emulated phone:

- **The goalkeeper, probable cause.** `save()` in `crates/football/src/play.rs` calls `self.act(p, Act::Hold, V2::ZERO)` as soon as the ball is caught, so the dive stops in the middle, after 0.1 to 0.4 s. The page (`Body.draw` in `client/football/stage.js`) then brings a body stretched out in the air back on its feet in about 0.1 s, and the ball goes from the ends of the arms to the chest, 1.05 m high, in one step (`carry()` in `play.rs`). Read in the code, not yet watched in a match.
- **The dive** turns the whole body by 77 degrees around the feet, arms spread like a cross, and nothing brings the hands to the ball.
- **The slide: not reproduced.** Nobody disappeared, but the pose is wrong. The body leans back by 72 degrees around the feet and is lifted by 5 units (10 cm). From the side it lies in the air, propped up on the heels. From behind, only the head and the back show, as if the legs were under the floor.
- **The fall** is a plank between the tips of the feet and the hands.
- Still to try for the slides: the version online, low and high quality, a real match with the network delay, an iPhone. The camera cuts the picture along the west wall with an oblique near plane (`look()`), which also changes the precision of the depth: a body close to the floor is what would suffer first.
- Since the second pull request of `football-street`, the computer slides more often, so this shows more.

From left to right, then below: a slide after 0.4 s, a dive after 0.3 s, a fall after 0.5 s, and the goalkeeper 0.1 s after the dive was replaced by the ball in the hands.

![The gestures before](img/football-gestures-before.webp)
