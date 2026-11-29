# The X11 windows' classes (WM_CLASS), one per line: "name class". For tools/linux/smoke.mjs, under Xvfb.
import ctypes, ctypes.util, sys
x = ctypes.cdll.LoadLibrary(ctypes.util.find_library('X11') or 'libX11.so.6')
x.XOpenDisplay.restype = ctypes.c_void_p
x.XDefaultRootWindow.restype = ctypes.c_ulong
x.XDefaultRootWindow.argtypes = [ctypes.c_void_p]
class Hint(ctypes.Structure): _fields_ = [('res_name', ctypes.c_char_p), ('res_class', ctypes.c_char_p)]
d = x.XOpenDisplay(None)
if not d: sys.exit(2)
root = x.XDefaultRootWindow(d)
def walk(w, depth=0):
    r = ctypes.c_ulong(); p = ctypes.c_ulong(); ch = ctypes.POINTER(ctypes.c_ulong)(); n = ctypes.c_uint()
    x.XQueryTree.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.POINTER(ctypes.c_ulong), ctypes.POINTER(ctypes.c_ulong), ctypes.POINTER(ctypes.POINTER(ctypes.c_ulong)), ctypes.POINTER(ctypes.c_uint)]
    x.XQueryTree(d, w, ctypes.byref(r), ctypes.byref(p), ctypes.byref(ch), ctypes.byref(n))
    for i in range(n.value):
        c = ch[i]
        h = Hint()
        x.XGetClassHint.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.POINTER(Hint)]
        if x.XGetClassHint(d, c, ctypes.byref(h)): print(h.res_name.decode(errors='replace'), h.res_class.decode(errors='replace'))
        if depth < 2: walk(c, depth + 1)
walk(root)
