#!/bin/sh
# Starts the four demo viewers on the test systems and opens them in the browser.
# They keep running after the terminal closes; "tools/demo.sh stop" ends them.
# Needs no network. The comparison views need testbed/kestrel-next and
# testbed/heron-next (python3 testbed/make-next.py, python3 testbed/make-heron-next.py).
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root" || exit 1

pkill -f 'viewer/bin/fprime-viz.ts .*--port 447[1-4]' 2>/dev/null
[ "$1" = "stop" ] && { echo "demo viewers stopped"; exit 0; }
sleep 1

mkdir -p "$root/release"
start() { # port, then the fprime-viz arguments
  port="$1"; shift
  nohup tools/bin/fprime-viz "$@" --no-open --port "$port" > "$root/release/demo-$port.log" 2>&1 &
}
start 4472 view testbed/kestrel/Kestrel
start 4471 diff testbed/kestrel/Kestrel testbed/kestrel-next
start 4473 view testbed/heron
start 4474 diff testbed/heron testbed/heron-next

for port in 4472 4471 4473 4474; do
  tries=0
  until curl -s -o /dev/null "http://127.0.0.1:$port/"; do
    tries=$((tries + 1))
    [ "$tries" -gt 40 ] && { echo "port $port did not start; see release/demo-$port.log"; exit 1; }
    sleep 0.5
  done
done

cat <<EOF
Kestrel (satellite, 86 instances)   http://127.0.0.1:4472/
Kestrel, comparison                 http://127.0.0.1:4471/
Heron (lander, 120 instances)       http://127.0.0.1:4473/
Heron, comparison                   http://127.0.0.1:4474/
EOF
[ "$1" = "--no-open" ] || open "http://127.0.0.1:4472/" "http://127.0.0.1:4471/" 2>/dev/null
