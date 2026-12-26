"""Tiny helper for vertical swimlanes (KMITL p.11 style) -> .drawio XML."""
from xml.sax.saxutils import escape

FONT = "Noto Sans, Noto Sans Thai"
BASE = f"fontFamily={FONT};fontSize=13;strokeColor=#000000;fontColor=#000000;whiteSpace=wrap;html=1;"
B_NOSZ = BASE.replace("fontSize=13;", "")
STY = {
    "proc": "rounded=0;fillColor=#FFFFFF;" + BASE,
    "dec": "rhombus;fillColor=#FFFFFF;" + B_NOSZ + "fontSize=12;",
    "io": "shape=parallelogram;perimeter=parallelogramPerimeter;size=0.12;fillColor=#FFFFFF;" + BASE,
    "term": "rounded=1;arcSize=50;fillColor=#FFFFFF;" + BASE,
    "merge": "ellipse;aspect=fixed;fillColor=#FFFFFF;" + BASE,
    "conn": "ellipse;aspect=fixed;fillColor=#FFFFFF;fontStyle=1;" + BASE,
    "frame": "rounded=0;fillColor=none;" + BASE,
    "title": "rounded=0;fillColor=#FFFFFF;fontStyle=1;fontSize=18;" + B_NOSZ,
    "head": "rounded=0;fillColor=#FFFFFF;fontStyle=1;fontSize=15;" + B_NOSZ,
    "phase": "rounded=0;fillColor=#FFFFFF;fontStyle=1;horizontal=0;fontSize=14;" + B_NOSZ,
}
EDGE = ("edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;endFill=1;strokeColor=#000000;"
        f"strokeWidth=1.5;fontFamily={FONT};fontSize=12;fontColor=#000000;labelBackgroundColor=#FFFFFF;")
SIZES = {"proc": (210, 60), "dec": (200, 96), "io": (240, 60), "term": (120, 44),
         "merge": (24, 24), "conn": (34, 34)}


class Swim:
    def __init__(self, title, lanes, phases, phase_w=70, title_h=50, head_h=44):
        """lanes: [(name, width)], phases: [(name, y_start, y_end)]"""
        self.cells, self.title, self.lanes, self.phases = [], title, lanes, phases
        self.phase_w, self.title_h, self.head_h = phase_w, title_h, head_h
        self.lane_x = []
        x = phase_w
        for _, w in lanes:
            self.lane_x.append(x)
            x += w
        self.width = x
        self.height = phases[-1][2]
        self.dy = 0  # added to every node y and edge point y (room for a block drawn above)
        self._frame()

    def _v(self, cid, style, value, x, y, w, h):
        v = escape(value, {'"': "&quot;"})
        self.cells.append(f'<mxCell id="{cid}" value="{v}" style="{style}" vertex="1" parent="1">'
                          f'<mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')

    def _line(self, cid, x1, y1, x2, y2, dashed=False):
        st = "endArrow=none;html=1;strokeColor=#000000;" + ("dashed=1;dashPattern=6 4;" if dashed else "")
        self.cells.append(f'<mxCell id="{cid}" style="{st}" edge="1" parent="1"><mxGeometry relative="1" as="geometry">'
                          f'<mxPoint x="{x1}" y="{y1}" as="sourcePoint"/><mxPoint x="{x2}" y="{y2}" as="targetPoint"/>'
                          f'</mxGeometry></mxCell>')

    def _frame(self):
        top = self.title_h + self.head_h
        self._v("title", STY["title"], self.title, 0, 0, self.width, self.title_h)
        self._v("h_phase", STY["head"], "", 0, self.title_h, self.phase_w, self.head_h)
        for i, ((name, w), x) in enumerate(zip(self.lanes, self.lane_x)):
            self._v(f"h_lane{i}", STY["head"], name, x, self.title_h, w, self.head_h)
            self._v(f"lane{i}", STY["frame"], "", x, top, w, self.height - top)
        for i, (name, ya, yb) in enumerate(self.phases):
            self._v(f"ph{i}", STY["phase"], name, 0, ya, self.phase_w, yb - ya)
            if i:
                self._line(f"sep{i}", self.phase_w, ya, self.width, ya, dashed=True)

    def node(self, cid, kind, value, cx, cy, w=None, h=None):
        dw, dh = SIZES[kind]
        w, h = w or dw, h or dh
        cy += self.dy
        self._v(cid, STY[kind], value, cx - w / 2, cy - h / 2, w, h)

    def edge(self, cid, s, t, label="", ex=None, ey=None, nx=None, ny=None, pts=()):
        st = EDGE
        if ex is not None:
            st += f"exitX={ex};exitY={ey};exitDx=0;exitDy=0;"
        if nx is not None:
            st += f"entryX={nx};entryY={ny};entryDx=0;entryDy=0;"
        p = ""
        if pts:
            p = '<Array as="points">' + "".join(f'<mxPoint x="{x}" y="{y + self.dy}"/>' for x, y in pts) + "</Array>"
        self.cells.append(f'<mxCell id="{cid}" value="{escape(label, {'"': '&quot;'})}" style="{st}" edge="1" parent="1" '
                          f'source="{s}" target="{t}"><mxGeometry relative="1" as="geometry">{p}</mxGeometry></mxCell>')

    def login(self, actor, xa, xs, xsr, home_id, home_text, home_w=300, home_h=70):
        """Start + sign-in block at the top of phase 1; ends at node `home_id` (system lane, y=390).

        Call before setting self.dy; the caller shifts the rest of the diagram down."""
        self.node("start", "term", "เริ่มต้น", xa, 125)
        self.node("lg_m", "merge", "", xa, 190)
        self.node("lg_input", "proc", f"เข้าสู่ระบบด้วยอีเมล<br>และรหัสผ่านของบัญชี<br>{actor}", xa, 270, 210, 70)
        self.node("lg_check", "dec", "อีเมลและรหัสผ่าน<br>ถูกต้องหรือไม่", xs, 270, 210, 100)
        self.node("lg_err", "io", "แสดงข้อความ<br>\"อีเมลหรือรหัสผ่าน<br>ไม่ถูกต้อง\"", xsr, 270, 170, 76)
        self.node(home_id, "io", home_text, xs, 390, home_w, home_h)
        self.edge("lg_e1", "start", "lg_m")
        self.edge("lg_e2", "lg_m", "lg_input")
        self.edge("lg_e3", "lg_input", "lg_check", "", 1, 0.5, 0, 0.5)
        self.edge("lg_e4", "lg_check", "lg_err", "ไม่", 1, 0.5, 0, 0.5)
        self.edge("lg_e5", "lg_err", "lg_m", "", 0.5, 0, 1, 0.5, pts=[(xsr, 190)])
        self.edge("lg_e6", "lg_check", home_id, "ใช่", 0.5, 1, 0.5, 0)

    def write(self, path, diagram_id):
        xml = (f'<mxfile host="drawio" agent="claude-code"><diagram id="{diagram_id}" name="{escape(self.title)}">'
               f'<mxGraphModel dx="1400" dy="900" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" '
               f'arrows="1" fold="1" page="1" pageScale="1" pageWidth="{self.width + 20}" '
               f'pageHeight="{self.height + 20}" math="0" shadow="0"><root><mxCell id="0"/>'
               f'<mxCell id="1" parent="0"/>' + "".join(self.cells) + '</root></mxGraphModel></diagram></mxfile>')
        open(path, "w").write(xml)
