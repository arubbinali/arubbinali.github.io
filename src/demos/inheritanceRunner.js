// Python that prepares the browser and then runs Inheritance.py itself.
// The original source is not rewritten: its blocking input() and sleep()
// calls are turned into awaits on the syntax tree, because a web page cannot
// block, rich's threaded progress bar is swapped for a single-threaded one,
// and the page draws the closing pie chart.
const RUNNER = `
import ast, json, os, sys, time, types
os.environ.update(TERM="xterm-256color", COLORTERM="truecolor", FORCE_COLOR="1",
                  COLUMNS=str(demo_columns), LINES="30")
import rich, rich.progress
from rich.console import Console
rich._console = Console()

def _track(sequence, description="Working...", **_):
    with rich.progress.Progress(auto_refresh=False) as progress:
        yield from progress.track(sequence, description=description)
rich.progress.track = _track

async def _sleep(seconds):
    await demo_sleep(seconds)
_real_sleep = time.sleep
time.sleep = _sleep

async def _input(prompt=""):
    return await demo_input(prompt)

# The script only calls plt.pie() and plt.show(), so the page draws the chart
# instead of making visitors download the whole of numpy and matplotlib.
_plt = types.ModuleType("matplotlib.pyplot")
_pie = {}
def _record(values, labels=None, autopct=None, **_):
    _pie["slices"] = [[str(name), float(value)] for name, value in zip(labels, values)]
_plt.pie = _record
_plt.show = lambda *_, **__: demo_chart(json.dumps(_pie.get("slices", [])))
_matplotlib = types.ModuleType("matplotlib")
_matplotlib.pyplot = _plt
sys.modules["matplotlib"] = _matplotlib
sys.modules["matplotlib.pyplot"] = _plt

class _Awaiter(ast.NodeTransformer):
    def visit_Call(self, node):
        self.generic_visit(node)
        if isinstance(node.func, ast.Name) and node.func.id in ("input", "sleep"):
            return ast.copy_location(ast.Await(node), node)
        return node

_tree = ast.fix_missing_locations(_Awaiter().visit(ast.parse(demo_source, "Inheritance.py")))
_code = compile(_tree, "Inheritance.py", "exec", flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)
try:
    await eval(_code, {"__name__": "__main__", "input": _input})
finally:
    time.sleep = _real_sleep
`;

export default RUNNER;
