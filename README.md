# Roblox-style story videos: a skill for Claude

Type one idea. Get a finished 3D story video with characters, narration, captions, music and sound effects.

![Frames from two videos made with this skill](demo/preview.jpg)

**Demos:** [Never Wave Back (scary, 50 s)](demo/never-wave-back.mp4) · [The Last Cookie (funny, 30 s)](demo/last-cookie.mp4) · [Normal 16:9 size (12 s)](demo/normal-size.mp4)

## Install

**Claude app or claude.ai**
1. Download **[roblox-shorts.zip](https://github.com/bappy-3/roblox-shorts/raw/main/roblox-shorts.zip)**. Don't unzip it. (GitHub's green "Code > Download ZIP" button gives you a different file that won't install.)
2. In Claude's settings, open Skills and upload the zip.
3. Allow code execution and package installs (network access to package managers) in Claude's settings. The first run needs them to set up the narrator.

**Claude Code**

Type these two commands inside Claude Code, one at a time:
```
/plugin marketplace add bappy-3/roblox-shorts
/plugin install roblox-shorts@bappy-3
```
If the skill doesn't show up, run `/reload-plugins` or restart Claude Code.

## Use

> Make a Roblox video about a haunted school bus

Claude asks two things, then makes the video:
1. **Size:** Shorts (vertical 9:16) or normal video (horizontal 16:9)
2. **Length:** 30 sec, 1 min, 1.5 min, 2 min or custom

You get `video.mp4`, `cover.jpg` and a caption for your post.

## What's inside

- **Story formula:** hook, character, problem, suspense, twist, ending, scaled to your length
- **Word-synced editing:** cuts, effects and captions can land on the exact spoken word
- **Built-in narrator:** 13 voice styles that run offline, with no API key (English only)
- **Music and effects:** generated for each video and matched to the story
- **Lots to build with:** 21 places, 69 props, 6 monsters, 41 actions, and custom props
- **Low token use:** Claude writes one short story file and the bundled engine does the rest

## Speed

| Computer | 50-second video |
|---|---|
| With a graphics chip (tested on an older MacBook) | about 4 minutes |
| No graphics chip, such as a cloud sandbox | estimated 10 minutes or more; it can pause and resume |

It needs Python 3.9+ and Chrome or Chromium. It has been tested on macOS. If something breaks on another system, please [open an issue](https://github.com/bappy-3/roblox-shorts/issues).

## Silent edition

[Blocky Shorts](blocky-shorts/) tells the story with captions only, with no AI voice and nothing to install.

## Contributing

Free and open source, and help is welcome. Read the [contributing guide](CONTRIBUTING.md) and [code of conduct](CODE_OF_CONDUCT.md). Report security problems as described in [SECURITY.md](SECURITY.md).

## License

Free to use, change and share, including in videos you earn money from: [MIT](LICENSE). The third-party parts below keep their own licenses.

## Credits

- [three.js](https://threejs.org) (MIT)
- [Kitten TTS 2 Nano](https://huggingface.co/KittenML/kitten-tts-2-nano) by KittenML (Apache 2.0)
- [Montserrat](https://github.com/JulietaUla/Montserrat) font (SIL Open Font License)

Their license files are included in the skill.

This is an unofficial fan project. It is not affiliated with or endorsed by Roblox Corporation.
