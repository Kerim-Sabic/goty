# Six small friendships

[Review the 24-second cut and six pairs](../design-log/compass/README.md#six-small-friendships). The short uses the wardrobe performances, including each partnership's original 1.67-second contact recording. It is a separate cast film. The longer brand film has its own script and production.

## Reproduce the stereo master

Choose a new output directory. Python needs Pillow and NumPy. FFmpeg and ffprobe must be on the search path.

```sh
python -B tools/companions.py .cache/cast-cut
python -B tools/companions-mix.py .cache/cast-cut/contacts.wav .cache/cast-cut/friends.wav
ffmpeg -n -v error -i .cache/cast-cut/Six-small-friendships.mp4 -i .cache/cast-cut/friends.wav -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 256k -movflags +faststart .cache/cast-cut/Witlands-companions.mp4
python -B tests/companions.py .cache/cast-cut .cache/cast-cut/Witlands-companions.mp4
```

The picture recipe checks the six take hashes and compares all 300 moving frames with the 12 poses of their own pair. It also compares 24 timed contacts to the expected pose. The stereo check decodes the delivery, compares the H.264 stream to the reviewed cut and measures offsets against the mix. The delivered file had 720 frames at 1920 × 1080, stereo AAC at 48 kHz and zero measured offset on each of the six performances. The result describes this encode. Playback latency varies by device.

[Pose strip](../design-log/compass/companions-beats.jpg) · [Alignment record](../design-log/compass/companions-alignment.json) · [Scene stills](../design-log/compass/companions.jpg)
