#!/bin/bash
# สร้าง .drawio และ .pdf ใหม่ทั้งหมด   usage: ./build.sh [โฟลเดอร์ชั่วคราว]
set -e; cd "$(dirname "$0")"; T=${1:-$(mktemp -d)}; export PYTHONDONTWRITEBYTECODE=1
python3 src/er.py ../../server/prisma/schema.prisma .
for f in 1nf 2nf 3nf current; do /opt/drawio/drawio --no-sandbox --user-data-dir="$T/p$f" -x -f pdf -a -o er-$f.pdf er-$f.drawio >/dev/null 2>&1 & done; wait
[ -n "$DATA" ] && python3 src/explain.py ../../server/prisma/schema.prisma . "$DATA" "$T"  # DATA = สำเนา dev.db
