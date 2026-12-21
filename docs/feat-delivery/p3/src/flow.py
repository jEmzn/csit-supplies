"""Plain flowchart canvas (no lanes) that reuses the shapes and edges of swim.py."""
from swim import Swim, STY


class Flow(Swim):
    def __init__(self, title, width, height, title_h=50):
        self.cells, self.title = [], title
        self.width, self.height = width, height
        self._v("title", STY["title"], title, 0, 0, width, title_h)
