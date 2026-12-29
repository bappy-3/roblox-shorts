# Contributing

Thanks for helping. Bug reports, new scenery, props, monsters, actions, better example stories, fixes for Windows or Linux and clearer docs are all welcome. By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Ideas and bugs

[Open an issue](https://github.com/bappy-3/roblox-shorts/issues/new/choose). For a large change, open one before writing code so we can agree on the approach.

## What is where

| Path | What it is |
|---|---|
| `roblox-shorts/` | The skill with spoken narration |
| `blocky-shorts/` | The caption-only plugin for Claude's plugin directory |
| `*/engine/` | Drawing, acting, camera, captions and sound (JavaScript) |
| `*/scripts/` | The Python driver |
| `SKILL.md` | The instructions Claude follows |
| `tools/` | Checks and zip building |

The two editions have **separate copies** of the engine. If your change applies to both, please make it in both, or say in your pull request that you only did one. The `blocky-shorts` copy is formatted for reading and is the easier one to study.

## Set up

You need Python 3.9+, Chrome (or Edge, Brave, Chromium) and Node 18+ for the syntax check.

1. Fork the repository and clone your fork.
2. Create a branch: `git checkout -b my-change`
3. Try your change on an example:
   ```bash
   cp blocky-shorts/skills/blocky-shorts/examples/last-cookie.json story.json
   python3 blocky-shorts/skills/blocky-shorts/scripts/make.py story.json
   ```
   Look at `story_video/sheet.jpg`. Add `--render` to make the video.
4. Before opening a pull request, run `python3 tools/check.py`

The first run of the `roblox-shorts` edition downloads a few Python packages into `~/.cache/roblox-shorts`.

## Rules

- Keep it free and offline: no paid services, API keys, tracking or network calls while making a video.
- Keep it kid-safe: tension is fine, gore is not.
- Only add work you made yourself or that has a license that allows it, and include that license. No game logos, copied characters or copyrighted music.
- `blocky-shorts` stays free of AI models, game brand names and package installs, because the plugin directory requires it.
- Keep `SKILL.md` short. Claude reads all of it every time, so every line costs tokens.
- Don't commit videos, and don't commit the `.zip` files: the maintainer rebuilds them. The directory has a 50 MB limit for the whole repository.

## Pull requests

Keep each one about a single change. Say what you changed, how you tested it and on which system. For anything you can see, attach a screenshot or the preview sheet. An automatic check runs on every pull request.

Your contribution is released under the [MIT License](LICENSE).

## For the maintainer: releasing

1. Run `python3 tools/build_zips.py` and commit the zips.
2. If `blocky-shorts` changed, raise `version` in its `plugin.json`.
3. Add a line to [CHANGELOG.md](CHANGELOG.md).
