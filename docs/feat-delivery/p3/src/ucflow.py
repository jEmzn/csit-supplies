"""One description of a use case -> swimlane and flowchart with the same steps (.drawio).

Only the actor of that use case and ระบบ take part. Another role appears only in the text of a
ระบบ step (for example "แจ้งเตือนผู้เบิก"), never as a lane.

A row holds nodes on one level. `slot` is the column inside the lane: 0 = main, 1, 2 = to the
right, -1, -2 = to the left. The flowchart puts both lanes in the same columns; use a tuple
(swimlane slot, flowchart slot) when they differ. Column widths and row heights are computed.
"""
import os
from xml.sax.saxutils import escape

from swim import B_NOSZ, EDGE, SIZES, STY

GAP_X, GAP_Y, PAD = 84, 46, 34
PHASE_W, TITLE_H, HEAD_H = 70, 74, 44
ABOVE_BELOW = "\u0e31\u0e34\u0e35\u0e36\u0e37\u0e38\u0e39\u0e47\u0e48\u0e49\u0e4a\u0e4b\u0e4c"  # Thai marks without width
HEIGHTS = {1: 46, 2: 60, 3: 78, 4: 96}


class UseCase:
    def __init__(self, uc, name, actor, pre):
        self.uc, self.name, self.actor, self.pre = uc, name, actor, pre
        self.rows, self.nodes, self.edges, self.phases = [], {}, [], []

    def phase(self, name):
        self.phases.append((name, len(self.rows)))

    def row(self, *nodes, beside=False):
        """beside: in the swimlane this row sits on the same level as the row before it."""
        for n in nodes:
            assert n["id"] not in self.nodes, n["id"]
            n["row"] = len(self.rows)
            self.nodes[n["id"]] = n
        self.rows.append(beside)

    def link(self, *path):
        """link("a", "b", "c") or with labels: link("a", ("ใช่", "b"))."""
        src = path[0]
        for step in path[1:]:
            label, dst = step if isinstance(step, tuple) else ("", step)
            self.edges.append((src, dst, label, None))
            src = dst

    def around(self, src, label, dst, side):
        """An edge that leaves by `side` (L/R) and runs down the neighbouring column."""
        self.edges.append((src, dst, label, side))

    # ------------------------------------------------------------------ layout
    def _place(self, swim):
        col = {}
        for n in self.nodes.values():
            lane = n["lane"] if swim else "f"
            key = (lane, n["slot"][0 if swim else 1])
            col[key] = max(col.get(key, 0), n["w"])
        for s, _, _, side in self.edges:
            if side:
                lane = self.nodes[s]["lane"] if swim else "f"
                col.setdefault((lane, 1 if side == "R" else -1), 40)
        x, lanes = (PHASE_W if swim else 0), []
        centre = {}
        for lane in ("a", "s") if swim else ("f",):
            left = x
            x += PAD
            for slot in sorted(k[1] for k in col if k[0] == lane):
                centre[lane, slot] = x + col[lane, slot] / 2
                x += col[lane, slot] + GAP_X
            x += PAD - GAP_X
            lanes.append((left, x - left))
        self.col = centre
        phase_rows = {r for _, r in self.phases if r}
        y, bottom, row_y, seps = TITLE_H + (HEAD_H if swim else 0) + 30, 0, [], {0: TITLE_H + HEAD_H}
        for r, beside in enumerate(self.rows):
            h = max(n["h"] for n in self.nodes.values() if n["row"] == r)
            if beside and swim:
                h0 = max(n["h"] for n in self.nodes.values() if n["row"] == r - 1)
                # both rows are centred on one line
                if h > h0:
                    row_y[-1] += (h - h0) / 2
                row_y.append(row_y[-1])
                bottom = row_y[-1] + max(h, h0) / 2
                y = bottom + GAP_Y
                continue
            if r in phase_rows and swim:
                seps[r] = y - GAP_Y / 2 + 6
                y += 24
            row_y.append(y + h / 2)
            bottom = y + h
            y = bottom + GAP_Y
        for n in self.nodes.values():
            lane = n["lane"] if swim else "f"
            n["x"], n["y"] = centre[lane, n["slot"][0 if swim else 1]], row_y[n["row"]]
        return x, bottom + 30, lanes, seps

    # ------------------------------------------------------------------ output
    def _v(self, cid, style, value, x, y, w, h):
        self.cells.append(f'<mxCell id="{cid}" value="{escape(value, {chr(34): "&quot;"})}" style="{style}" '
                          f'vertex="1" parent="1"><mxGeometry x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" '
                          'as="geometry"/></mxCell>')

    def _edge(self, i, s, t, label, side, swim):
        a, b = self.nodes[s], self.nodes[t]
        pts, near = [], False
        if side:
            lane = a["lane"] if swim else "f"
            cx = self.col[lane, 1 if side == "R" else -1]
            out = (1, .5) if side == "R" else (0, .5)
            if b["x"] == cx:
                into, pts = (.5, 0), [(cx, a["y"])]
            else:
                into, pts = ((1, .5) if cx > b["x"] else (0, .5)), [(cx, a["y"]), (cx, b["y"])]
            near = True
        elif a["y"] == b["y"]:
            out, into = ((1, .5), (0, .5)) if b["x"] > a["x"] else ((0, .5), (1, .5))
        else:
            assert b["y"] > a["y"], f"{self.uc}: {s} -> {t} goes up, use a connector"
            out = (.5, 1)
            if a["x"] == b["x"]:
                into = (.5, 0)
            else:
                into, pts, near = ((0, .5) if b["x"] > a["x"] else (1, .5)), [(a["x"], b["y"])], True
                if self._blocked(a, b, [(a["x"], b["y"]), (b["x"], b["y"])]):  # come in from above instead
                    top = min(n["y"] - n["h"] / 2 for n in self.nodes.values() if n["row"] == b["row"])
                    into, pts = (.5, 0), [(a["x"], top - GAP_Y / 2), (b["x"], top - GAP_Y / 2)]
        start = (a["x"] + (out[0] - .5) * a["w"], a["y"] + (out[1] - .5) * a["h"])
        assert not (hit := self._blocked(a, b, [start, *pts, (b["x"], b["y"])])), f"{self.uc}: {s} -> {t} crosses {hit}"
        st = EDGE + (f"exitX={out[0]};exitY={out[1]};exitDx=0;exitDy=0;"
                     f"entryX={into[0]};entryY={into[1]};entryDx=0;entryDy=0;")
        arr = ('<Array as="points">' + "".join(f'<mxPoint x="{x:g}" y="{y:g}"/>' for x, y in pts) + "</Array>"
               if pts else "")
        pos = ""
        if label and near:  # keep the label by the decision it belongs to
            route = [(a["x"], a["y"] + a["h"] / 2) if not side else (a["x"] + (a["w"] / 2) * (1 if side == "R" else -1), a["y"]),
                     *pts, (b["x"], b["y"])]
            total = sum(abs(p[0] - q[0]) + abs(p[1] - q[1]) for p, q in zip(route, route[1:]))
            pos = f' x="{2 * (26 if not side else 30) / total - 1:.3f}"'
        self.cells.append(f'<mxCell id="e{i}" value="{escape(label, {chr(34): "&quot;"})}" style="{st}" edge="1" '
                          f'parent="1" source="{s}" target="{t}"><mxGeometry{pos} relative="1" as="geometry">'
                          f'{arr}</mxGeometry></mxCell>')

    def _blocked(self, a, b, route):
        """A node other than a and b that the route runs through."""
        for (x1, y1), (x2, y2) in zip(route, route[1:]):
            for n in self.nodes.values():
                if n is not a and n is not b and min(x1, x2) < n["x"] + n["w"] / 2 and max(x1, x2) > n["x"] - n["w"] / 2 \
                        and min(y1, y2) < n["y"] + n["h"] / 2 and max(y1, y2) > n["y"] - n["h"] / 2:
                    return n["id"]
        return None

    def _line(self, cid, y, x1, x2):
        self.cells.append(f'<mxCell id="{cid}" style="endArrow=none;html=1;strokeColor=#000000;dashed=1;'
                          f'dashPattern=6 4;" edge="1" parent="1"><mxGeometry relative="1" as="geometry">'
                          f'<mxPoint x="{x1:g}" y="{y:g}" as="sourcePoint"/><mxPoint x="{x2:g}" y="{y:g}" '
                          'as="targetPoint"/></mxGeometry></mxCell>')

    def _write(self, path, swim):
        self.cells = []
        width, height, lanes, seps = self._place(swim)
        kind = "Swimlane" if swim else "Flowchart"
        title = (f"{kind} {self.uc} {self.name}<br><font style='font-size:12px;font-weight:normal'>"
                 f"{'เงื่อนไขก่อนเริ่ม: ' + self.pre}</font>")
        self._v("title", STY["title"], title, 0, 0, width, TITLE_H)
        if swim:
            top = TITLE_H + HEAD_H
            self._v("h_phase", STY["head"], "", 0, TITLE_H, PHASE_W, HEAD_H)
            for i, ((x, w), name) in enumerate(zip(lanes, (self.actor, "ระบบ"))):
                self._v(f"h_lane{i}", STY["head"], name, x, TITLE_H, w, HEAD_H)
                self._v(f"lane{i}", STY["frame"], "", x, top, w, height - top)
            ys = [seps[r] for _, r in self.phases] + [height]
            for i, (name, _) in enumerate(self.phases):
                self._v(f"ph{i}", STY["phase"], name, 0, ys[i], PHASE_W, ys[i + 1] - ys[i])
                if i:
                    self._line(f"sep{i}", ys[i], PHASE_W, width)
        else:
            self._v("actor", "text;align=left;verticalAlign=middle;" + B_NOSZ + "fontSize=13;strokeColor=none;",
                    f"ผู้ใช้งาน: {self.actor}", 12, TITLE_H + 4, 260, 24)
        for n in self.nodes.values():
            self._v(n["id"], STY[n["kind"]], n["text"], n["x"] - n["w"] / 2, n["y"] - n["h"] / 2, n["w"], n["h"])
        for i, (s, t, label, side) in enumerate(self.edges):
            self._edge(i, s, t, label, side, swim)
        xml = (f'<mxfile host="drawio" agent="claude-code"><diagram id="{self.uc.lower()}-{kind.lower()}" '
               f'name="{kind} {self.uc}"><mxGraphModel dx="1400" dy="900" grid="1" gridSize="10" guides="1" '
               f'tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="{width + 20:g}" '
               f'pageHeight="{height + 20:g}" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>'
               + "".join(self.cells) + "</root></mxGraphModel></diagram></mxfile>\n")
        with open(path, "w", encoding="utf-8") as f:
            f.write(xml)

    def write(self, out_dir, suffix="", swimlane=True):
        self.check()
        stem = self.uc.lower().replace("-", "") + suffix
        self._write(os.path.join(out_dir, f"flowchart-{stem}.drawio"), False)
        if swimlane:
            self._write(os.path.join(out_dir, f"swimlane-{stem}.drawio"), True)

    def check(self):
        """Every step can be reached and left, and every connector letter has both ends."""
        src, dst = {e[0] for e in self.edges}, {e[1] for e in self.edges}
        for i, n in self.nodes.items():
            if n["kind"] == "conn":
                ends = {(m["id"] in src, m["id"] in dst) for m in self.nodes.values()
                        if m["kind"] == "conn" and m["text"] == n["text"]}
                assert ends == {(True, False), (False, True)}, f"{self.uc}: connector {n['text']}"
                continue
            assert i in dst or n["text"] == "เริ่มต้น", f"{self.uc}: nothing leads to {i}"
            assert i in src or n["text"] == "สิ้นสุด", f"{self.uc}: {i} leads nowhere"
            if n["kind"] == "dec":
                out = [e[2] for e in self.edges if e[0] == i]
                assert len(out) > 1 and all(out), f"{self.uc}: decision {i} needs labelled ways out"


def _node(lane, kind, cid, text="", slot=0, w=None, h=None):
    dw, dh = SIZES[kind]
    lines = text.count("<br>") + 1
    if kind in ("proc", "io"):
        dh = HEIGHTS[lines]
        longest = max(sum(c not in ABOVE_BELOW for c in t) for t in text.split("<br>"))
        dw = max(200, longest * 8.2 + (70 if kind == "io" else 28))
    elif kind == "dec":
        dw, dh = (220, 104) if lines <= 2 else (250, 124) if lines == 3 else (280, 146)
    slot = slot if isinstance(slot, tuple) else (slot, slot)
    return {"id": cid, "lane": lane, "kind": kind, "text": text, "slot": slot, "w": w or dw, "h": h or dh}


def a(kind, cid, text="", slot=0, **kw):
    """A step of the actor."""
    return _node("a", kind, cid, text, slot, **kw)


def s(kind, cid, text="", slot=0, **kw):
    """A step of ระบบ."""
    return _node("s", kind, cid, text, slot, **kw)
