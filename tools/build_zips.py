#!/usr/bin/env python3
"""Rebuilds the two upload zips from the skill folders."""
import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKILLS = {'roblox-shorts.zip': 'roblox-shorts', 'blocky-shorts.zip': 'blocky-shorts/skills/blocky-shorts'}

for target, folder in SKILLS.items():
    source = os.path.join(ROOT, folder)
    with zipfile.ZipFile(os.path.join(ROOT, target), 'w', zipfile.ZIP_DEFLATED) as archive:
        for here, folders, files in os.walk(source):
            folders[:] = sorted(f for f in folders if f not in ('__pycache__', 'evals'))
            for file in sorted(files):
                if file != '.DS_Store' and not file.endswith('.pyc'):
                    path = os.path.join(here, file)
                    archive.write(path, os.path.join(os.path.basename(source), os.path.relpath(path, source)))
    print(f'{target}: {os.path.getsize(os.path.join(ROOT, target)) / 1e6:.1f} MB')
