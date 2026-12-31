#!/usr/bin/env bash
# The film of the site out of its frames: bash site/shoot/encode.sh FRAMES_DIR. AV1 for browsers that have it, H.264 for all others.
set -euo pipefail
frames=$1 out=$(cd "$(dirname "$0")/../media" && pwd) log=$(mktemp -d)
make() { ffmpeg -loglevel error -y -framerate 60 -pattern_type glob -i "$frames/*.jpg" -vf "scale=$1:in_range=full:out_range=tv:out_color_matrix=bt709:flags=lanczos,format=yuv420p" \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -an "${@:2}"; }
x264=(-c:v libx264 -preset slow -profile:v high -b:v 4000k -maxrate 8000k -bufsize 8000k -passlogfile "$log/pass")
make 1280:720 "${x264[@]}" -pass 1 -f null /dev/null
make 1280:720 "${x264[@]}" -pass 2 -movflags +faststart "$out/film.mp4"
make 1600:900 -c:v libsvtav1 -preset 4 -b:v 3600k -g 240 "$out/film.webm"
ffmpeg -loglevel error -y -i "$out/film.mp4" -frames:v 1 -vf "scale=1200:-2,crop=1200:630" -q:v 4 "$out/card.jpg"
rm -r "$log"
