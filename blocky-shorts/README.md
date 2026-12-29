# Blocky Shorts

Type one idea and get a finished 3D story video: blocky characters, giant monsters, big captions timed word by word, music and sound effects. The story is told with captions, so there is no spoken narration.

## Install

- **From Claude's plugin directory**, once it is listed there: search for **Blocky Shorts** and install it.
- **By hand:** download [blocky-shorts.zip](https://github.com/bappy-3/roblox-shorts/raw/main/blocky-shorts.zip), don't unzip it, and upload it under Skills in Claude's settings. Code execution must be allowed.

## Use

Ask Claude something like:

> Make a scary blocky short about a haunted school bus

Claude asks for the size (vertical Shorts or normal 16:9) and the length (30 seconds to 2 minutes, or custom), writes the story, checks a preview and makes the video. You get `video.mp4`, `cover.jpg` and a caption for your post.

## What you need

- Python 3.9 or newer
- Google Chrome, Microsoft Edge, Brave or Chromium

If ffmpeg is already installed it is used to write the MP4. Otherwise the browser writes it. Plain Chromium without ffmpeg may not be able to write MP4 files; Google Chrome can.

A graphics chip makes it much faster. Without one, rendering is slow, but it can pause and continue.

## What it runs on your computer

- Claude writes a small `story.json` and runs one Python script, `make.py`. It uses only Python's standard library and installs nothing.
- The script starts your browser in the background, with a temporary empty profile, and opens a page that draws the video with three.js. Your own browser profile, tabs and sign-ins are not used.
- The page and the script talk through a small web server that only this computer can reach (127.0.0.1). It stops when the script ends.
- When the script runs as root in a container, it starts the browser with `--no-sandbox`, because Chrome does not start there without it. The browser only opens the bundled page.
- Files are written to a folder next to your story file. The skill sends nothing to any outside service, and collects no data.

All pictures are drawn by ordinary 3D code, and all music and effects are made from oscillators and noise. No AI image, video, voice or music model is used.

## License

MIT, see `LICENSE`. The bundled three.js is MIT, and the Montserrat font uses the SIL Open Font License. Their license texts are in the skill's `engine/vendor` folder.
