# Intro video source
`scenes.js` has the picture (each person's bit is in `BIT`), `mix.py` the music, effects and voices, `plan.py` the timing.
To rebuild (Python with numpy, scipy, soundfile, playwright; Chrome; ffmpeg), run from this folder:
1. Copy `../data/game.json` here. `python3 plan.py && python3 mix.py` makes `timeline.json` and `mix.wav`.
2. `python3 -m http.server 8124 &` then `python3 render.py 0 <total seconds> video.mp4` (total is printed by plan.py; Chrome's path is set in render.py).
3. `ffmpeg -i video.mp4 -i mix.wav -c:v libx264 -preset fast -b:v 4000k -maxrate 6500k -bufsize 9000k -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart ../public/intro.mp4`
4. `node sig.js` so the game accepts the new video.
