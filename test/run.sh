#!/bin/bash
# Starts the box's connection code and the built site, then runs the whole tour.
cd "$(dirname "$0")"; pkill -f 'il.pini.home.Box'; sleep 2
(java -cp out:json.jar il.pini.home.Box >/tmp/box.log 2>&1 &); curl -s -o /dev/null --noproxy '*' 127.0.0.1:5720/ || (node serve.mjs >/tmp/serve.log 2>&1 &)
for i in $(seq 25); do curl -s -m 3 --noproxy '*' 127.0.0.1:5721/state | grep -q '{' && break; sleep 1; done
timeout 230 python3 e2e.py 2>&1 | cut -c1-170 | grep -v "^PASS"; pkill -f 'il.pini.home.Box'
