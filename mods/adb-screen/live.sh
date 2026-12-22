#!/bin/sh
# live.sh SERIAL [MACHINE] [TITLE]: the macOS/Linux twin of live.ps1. A smooth live window of
# the device through scrcpy; a device on another machine is reached over ssh (5038 -> its adb
# server, its 27183 back here for the video).
serial=$1; machine=$2; title=${3:-$1}
command -v scrcpy >/dev/null || { echo "scrcpy not found: install it (brew install scrcpy / apt install scrcpy)"; exit 1; }
set -- -s "$serial" --no-audio --always-on-top --window-title "$title (live)"
if [ -z "$machine" ]; then
  echo "Live view of $title. Close its window to stop."
  exec scrcpy "$@" --max-size 1600 --video-bit-rate 8M
fi
echo "Connecting to $machine over ssh (adb on 5038, video on 27183)..."
ssh -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=15 -L 5038:localhost:5037 -R 27183:localhost:27183 "$machine" &
tunnel=$!
trap 'kill $tunnel 2>/dev/null' EXIT INT TERM
i=0
until (echo > /dev/tcp/127.0.0.1/5038) 2>/dev/null || nc -z 127.0.0.1 5038 2>/dev/null; do
  kill -0 $tunnel 2>/dev/null || { echo "ssh ended before the tunnel was up."; exit 1; }
  i=$((i+1)); [ $i -gt 600 ] && { echo "The tunnel did not come up in 3 minutes."; exit 1; }
  sleep 0.3
done
echo "Live view of $title on $machine. Close its window to stop."
ADB_SERVER_SOCKET=tcp:localhost:5038 scrcpy "$@" --max-size 1024 --video-bit-rate 2M --max-fps 30
