---
name: blocky-shorts
description: Makes finished, ready-to-upload 3D story videos with blocky game-style characters, vertical Shorts or normal horizontal YouTube size (MP4 with animated characters, giant monsters, big word-timed captions, music and sound effects, no spoken voice) from a one-line idea. Use this whenever someone wants a blocky-character animation, a block-game style story video, a YouTube Short, reel or TikTok story with a hook and twist, or a scary or funny kids story short, even if they only say "make a short about..." and never mention the skill. Also use it for ideas, scripts or edits for such videos.
---

# Blocky story videos

You write one small `story.json`. The bundled engine does everything else: 3D, acting, camera, captions, score, sound effects, MP4. Do not read or edit files in `engine/` or `scripts/`; everything you need is on this page.

These films have no spoken voice: viewers **read** the story from big captions that appear one to three words at a time. If the user asks for narration, tell them they can record it over the finished video.

## 1. Ask size and length first
Before doing anything else, ask both in one message (use the question tool if there is one). Skip whatever the user already told you; "short", "reel" or "TikTok" means Shorts.
1. **"What size? Shorts, vertical 9:16 (recommended) · Normal video, horizontal 16:9"** → `"format":"shorts"` or `"format":"normal"`
2. **"How long? 30 sec · 1 min · 1.5 min · 2 min · custom"** → `"length"` in seconds
No idea given? Ask for it in the same message, and offer to surprise them. Then work without further questions.

## 2. Write the story
Beats scale to any length (the 50 s formula is 0-2 / 2-8 / 8-20 / 20-35 / 35-45 / 45-50):

| `b` | share | job |
|---|---|---|
| hook | 0-4% | Threat already on screen, one line of 6-9 words |
| hero | 4-16% | One name, one relatable detail, one odd detail |
| problem | 16-40% | A rule, then the reason someone will break it |
| suspense | 40-70% | Shorter lines, tighter cameras, a false escape |
| twist | 70-90% | Flips what the hook meant |
| end | 90-100% | Last line sticks, or loops into the first line |

| length | words | shots |
|---|---|---|
| 30 s | 65-78 | 9-10 |
| 60 s | 130-155 | 18-20 |
| 90 s | 200-235 | 27-30 |
| 120 s | 265-315 | 36-40 |

Custom: about 2.4 words per second, one shot per 3 s. From 90 s up, add a mini-cliffhanger every 15 s so problem and suspense come in waves.

**What makes it hit**
- Hook patterns: *rule* ("If your shadow waves, don't wave back"), *countdown* ("Leo has 10 seconds to live"), *wrong detail* ("Mia's mom is in the kitchen. And upstairs."), *forbidden object*, *impossible choice*. Never open with a greeting or a name.
- Find the twist first, then plant one innocent clue for it in `problem`. Strong twists: the monster was protecting them; the storyteller is the monster; the helper was the threat; the rule was a lie; it already happened; the hero is the one being warned about.
- Write for fast reading: 3-8 word sentences, short common words, concrete nouns, present danger. Every line must raise a question or answer one. Cut the rest.
- Let the picture carry facts. Do not say "he was scared"; show `scared`.
- Mix emotions: one funny or sweet beat makes the scare land. Happy, funny, sad and epic stories use the same beats with a different `music` and `mood`.
- Invent original characters and plots. Do not copy an existing video or character, or use a game's name or logo. Keep it kid-safe: tension yes, gore no.

## 3. story.json
Read `examples/never-wave-back.json` once if you have not used this skill in the conversation; it is a complete 50 s film.

```json
{"title":"...","format":"shorts","length":60,"music":"creepy","set":"bedroom","mood":"night",
"cast":{"leo":"boy hair:spiky#d62828 shirt:hoodie#e63946","him":"monster:grin"},
"shots":[
{"b":"hook","say":"If a giant waves at you, *never* wave back.","card":"NEVER/WAVE BACK","set":"street",
 "who":{"him":"0,-6 s1.5 grin wave","leo":"-.6,1.2 look:him"},"cam":"wide him low push | @never close him crash"},
{"b":"problem","say":["But Leo waved.","leo: Hello?"],"who":{"leo":"0,0 worried | @waved smug wave","door":"-2,-2 | .7 open"},
 "cam":"mid leo push | @waved close leo crash","fx":"slowmo@waved","sfx":"heartbeat"}],
"post":"Title 😱\n\nQuestion for comments?\n\n#shorts #story #animation"}
```

**Rules**
- `|` changes something mid-shot. Start a segment with `@word` (the moment that word appears) or a fraction (`.5`). It works in `who` and `cam`; `fx` and `sfx` take `name@word`. Syncing to words is what makes it feel edited, so use it in most shots.
- `*word*` = big yellow caption. One per line at most.
- `say`: plain text is the storyteller (white), `"name: text"` is that character talking (coloured caption, lips moving), a list plays in order. Frame the character who is talking so it is clear whose words they are. `t` = minimum seconds for a silent or held shot.
- `set`, `mood` carry over until changed. `who` lists everyone visible; leave it out to keep the same people. `card` = big top text, `/` = new line; use it on the hook.
- Position is `x,z` (or `x,y,z`). Camera side is +z, a kid is 2.7 tall. Keep x within ±3, z -5 to 2 indoors. Shorts are narrow: put two people at x ±.8 and monsters behind at z -2 to -6. Normal is wide: spread people to x ±1.5, fill the sides with props, and put monsters beside the hero as well as behind. In normal size leave `#shorts` out of `post`.
- `a>b` moves during the segment: `0,-9>0,-3 run`. `s2` scales. Monsters are 5 tall at s1; use s1.3-2 outdoors, s1 indoors.
- `look:name`, `away`, `yaw:90`; `+lantern` holds a prop, `-` drops it.

**cam**: size + target(s) + angle + move, e.g. `close leo low push`; two names frame both.
sizes `xclose close mid full wide epic` · angles `low high top side behind front dutch`, `ots a b` (over a's shoulder at b), `pov a b` (through a's eyes) · moves `push pull orbit crane drop whip crash vertigo static shake`
Cut every 1.5-3 s, never the same camera twice in a row. Low angle = powerful, high = helpless, `crash` = shock, slow `push` = dread, `vertigo` = realisation.

**cast** kinds: `boy girl kid man woman robot zombie doll ghost pet:cat pet:dog monster:grin|stalker|shadow|teddy|blob|clown`
options: `hair:` short messy spiky mohawk afro long bob pigtails buns pony bald · `shirt:` plain hoodie suit overall stripes hoops dots check stars · `hat:` cap beanie nightcap tophat crown horns party halo santa antenna foam bow hood · `outfit:` (monsters) stripes dots suit plain · each takes `#hex` · `skin:` light tan brown dark pale yellow blue green gray white or #hex · `pants:#` `skirt:#` `shoes:#` `eyes:#` `logo:★` `bag` `cape` `glasses`
Give the hero one bold colour nobody else wears.

**emotions**: neutral happy grin laugh scared shock worried sad cry angry squint sleep smug dizzy love evil blank pain
**actions**: idle walk run sneak panic jump scared tremble hide point wave sit lie fall float fly dance reach lunge loom peek grab hold carry look up down shush cheer clap cry roar stomp shrug knock think cover spin freeze climb
**props** (go in `who`; `door#2` for a second one; `#hex` colours, `text:HI_THERE` labels): door bed table chair desk sofa shelf lamp lantern candle tree pine deadtree bush house building gift box crate chest key coin gem star heart phone tv computer mirror window clock book note sign balloon cake duck teddy spider rock mushroom car bus toilet bathtub shower portal moon eyes button lever cage locker fence streetlight tomb campfire well castle boat rocket ball sword flashlight bottle egg hole cloud web
prop verbs: `open close spin bounce hover rattle tip` · any entity: `pop grow shrink rise sink gone`
**sets**: bedroom bathroom classroom hallway kitchen living basement lab castle store | street forest graveyard playground city snow beach cave sky space void
**moods**: day warm sunset cold dream | night horror dark blood toxic. Start brighter than you end; contrast sells the scare.
**fx**: flash red black fadein fadeout glitch vhs speed lightning confetti rain snow embers dust fireflies bubbles hearts smoke shake freeze slowmo `circle:name` `text:RUN` `count:3` `like` (subscribe button) none
**sfx**: boom whoosh riser sting heartbeat knock creak step pop ding coin magic glitch tick thunder growl roar laugh scream splash crash powerup fail boing scratch whisper alarm click bell wind crunch gulp silence
**music**: creepy tense mystery happy funny epic sad none

The engine already adds: a hook boom, a riser, silence, flash and sting at the twist, footsteps, door creaks, cut whooshes, and a score that follows the beats. Add only what is special to your story.

Missing prop? Build it at top level, then use it by name: `"make":{"ufo":"ball 0,1,0 .6 #8cf glass; cyl 0,.8,0 1.4,.2 #999 metal; ring 0,.7,0 1.2,.05 #0f8 glow"}` (shapes `box ball cyl cone ring`, then position, size, colour, `r90,0,0` to rotate).

## 4. Preview, then render
```bash
python3 SKILL_DIR/scripts/make.py story.json            # checks + sheet.jpg
python3 SKILL_DIR/scripts/make.py story.json --render   # video.mp4, cover.jpg, post.txt
```
1. Preview prints beat timing and `FIX:` lines. Fix them all in one edit, then preview again.
2. Look at `sheet.jpg` once: is the hook frame gripping, are faces visible, does the twist read? Fix what fails.
3. Render. With a GPU a minute of video takes 2-4 minutes. On CPU (cloud sandboxes) it takes much longer, so add `--budget 240` and repeat the same command while it prints `PAUSED`; it resumes where it stopped. Tell the user it is rendering.
4. Give the user `video.mp4` and `cover.jpg`, plus the text in `post.txt`. In one line, offer a change of twist, music or length.

For changes, edit only the affected shots and render again. The script needs Python 3.9+ and Chrome, installs nothing and contacts no outside service. If it says that Chrome or an MP4 writer is missing, pass that on to the user instead of installing anything yourself.
