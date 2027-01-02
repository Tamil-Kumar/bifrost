/* Real pointer and keyboard input for the end-to-end tests on a Mac (Quartz events), with the commands of xinput.py:
     move X Y, down B, up B, wheel DIR N, key K, keydown K, keyup K, pos, cursor
   Names of keys are X's, as the tests have them. Control_L is the Command key: what it does elsewhere, Command does on a
   Mac. The Control key itself is Mac_Control.
   (A press where the last one was, soon after it, is a double click: on a Mac whoever sends one has to say so.)
   Beyond xinput.py's:
     modes, mode W H                     the sizes the screen can be, and making it one of them, until you log out
     pad PHASE MOMENTUM DX DY            one step of two fingers on a touchpad. PHASE: none, began, changed, ended;
                                         MOMENTUM (the coasting macOS adds once they lift): none, began, changed, ended
     zoom PHASE AMOUNT                   two fingers moving apart on the touchpad: began, changed (by .1, a tenth bigger), ended
   clang -O2 -framework ApplicationServices -o macinput macinput.c */
#include <ApplicationServices/ApplicationServices.h>
#include <math.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

static CGEventSourceRef src;
static CGEventFlags held;
static int button = -1, clicks = 1, lastButton = -1;
static CGPoint at, pressed;   /* where the pointer was sent, and where the last press was */
static int sent;
static CFAbsoluteTime when;

struct name { const char *n; int code; CGEventFlags flag; };
static const struct name NAMES[] = {
  {"Return", 36, 0}, {"Tab", 48, 0}, {"space", 49, 0}, {"BackSpace", 51, 0}, {"Escape", 53, 0}, {"Delete", 117, 0},
  {"Control_L", 55, kCGEventFlagMaskCommand}, {"Shift_L", 56, kCGEventFlagMaskShift}, {"Alt_L", 58, kCGEventFlagMaskAlternate},
  {"Mac_Control", 59, kCGEventFlagMaskControl}, {"Fn", 63, kCGEventFlagMaskSecondaryFn}, {"Left", 123, 0}, {"Right", 124, 0}, {"Down", 125, 0}, {"Up", 126, 0},
  {"Home", 115, 0}, {"End", 119, 0}, {"Prior", 116, 0}, {"Next", 121, 0}, {"period", 47, 0}, {"comma", 43, 0}, {"slash", 44, 0},
  {"minus", 27, 0}, {"equal", 24, 0}, {"bracketleft", 33, 0}, {"bracketright", 30, 0}, {"backslash", 42, 0}, {"semicolon", 41, 0},
  {"apostrophe", 39, 0}, {"grave", 50, 0}, {"F1", 122, 0}, {"F2", 120, 0}, {"F3", 99, 0}, {"F4", 118, 0}, {"F5", 96, 0}, {"F6", 97, 0},
  {"F7", 98, 0}, {"F8", 100, 0}, {"F9", 101, 0}, {"F10", 109, 0}, {"F11", 103, 0}, {"F12", 111, 0},
};
static const char *ROWS = "asdfhgzxcv\0bqweryt123465=97-80]ou[ip\0lj'k;\\,/nm.";   /* keycodes 0 to 47, in order */

static int find(const char *k, CGEventFlags *flag) {
  *flag = 0;
  for (size_t i = 0; i < sizeof NAMES / sizeof *NAMES; i++) if (!strcmp(NAMES[i].n, k)) { *flag = NAMES[i].flag; return NAMES[i].code; }
  if (k[0] && !k[1]) for (int i = 0; i < 48; i++) if (ROWS[i] == k[0]) return i;
  return -1;
}
static void post(CGEventRef e) { CGEventPost(kCGHIDEventTap, e); CFRelease(e); usleep(2000); }
static int press(const char *k, int down) {
  CGEventFlags f;
  int code = find(k, &f);
  if (code < 0) return 0;
  if (f) held = down ? held | f : held & ~f;
  CGEventRef e = CGEventCreateKeyboardEvent(src, (CGKeyCode)code, down);
  CGEventFlags more = code >= 123 && code <= 126 ? kCGEventFlagMaskNumericPad | kCGEventFlagMaskSecondaryFn : 0;
  CGEventSetFlags(e, held | more);
  post(e);
  return 1;
}
static CGPoint where(void) { CGEventRef e = CGEventCreate(NULL); CGPoint p = CGEventGetLocation(e); CFRelease(e); return p; }
static CGPoint here(void) { return sent ? at : where(); }   /* (the system's own idea of it can be a moment behind) */
static void mouse(CGPoint p, int b, int what) {   /* what: 0 moved, 1 down, 2 up */
  CGMouseButton mb = b == 3 ? kCGMouseButtonRight : b == 2 ? kCGMouseButtonCenter : b > 3 ? (CGMouseButton)(b - 5) : kCGMouseButtonLeft;
  CGEventType t = what == 0 ? (button < 0 ? kCGEventMouseMoved : button == 1 ? kCGEventLeftMouseDragged : button == 3 ? kCGEventRightMouseDragged : kCGEventOtherMouseDragged)
    : what == 1 ? (b == 1 ? kCGEventLeftMouseDown : b == 3 ? kCGEventRightMouseDown : kCGEventOtherMouseDown) : (b == 1 ? kCGEventLeftMouseUp : b == 3 ? kCGEventRightMouseUp : kCGEventOtherMouseUp);
  CGEventRef e = CGEventCreateMouseEvent(src, t, p, mb);
  CGEventSetFlags(e, held);
  if (what) CGEventSetIntegerValueField(e, kCGMouseEventClickState, clicks);
  post(e);
}
static int phase(const char *s, int momentum) {
  if (!strcmp(s, "began")) return 1;
  if (!strcmp(s, "changed")) return 2;
  if (!strcmp(s, "ended")) return momentum ? 3 : 4;
  return 0;
}

static int mode(size_t w, size_t h) {   /* (0 0: says them all) */
  CFArrayRef all = CGDisplayCopyAllDisplayModes(CGMainDisplayID(), NULL);
  int ok = 0;
  for (CFIndex i = 0; all && i < CFArrayGetCount(all); i++) {
    CGDisplayModeRef m = (CGDisplayModeRef)CFArrayGetValueAtIndex(all, i);
    if (!w) printf("%zux%zu ", CGDisplayModeGetWidth(m), CGDisplayModeGetHeight(m));
    else if (CGDisplayModeGetWidth(m) == w && CGDisplayModeGetHeight(m) == h) {
      CGDisplayConfigRef c;
      ok = CGBeginDisplayConfiguration(&c) == kCGErrorSuccess && CGConfigureDisplayWithDisplayMode(c, CGMainDisplayID(), m, NULL) == kCGErrorSuccess && CGCompleteDisplayConfiguration(c, kCGConfigureForSession) == kCGErrorSuccess;
      if (ok) break;
    }
  }
  if (all) CFRelease(all);
  return ok;
}

int main(void) {
  char line[256], a[5][64];
  src = CGEventSourceCreate(kCGEventSourceStateHIDSystemState);
  setvbuf(stdout, NULL, _IOLBF, 0);
  while (fgets(line, sizeof line, stdin)) {
    memset(a, 0, sizeof a);
    sscanf(line, "%63s %63s %63s %63s %63s", a[0], a[1], a[2], a[3], a[4]);
    const char *out = "ok";
    if (!strcmp(a[0], "move")) { at = CGPointMake(atof(a[1]), atof(a[2])); sent = 1; mouse(at, button < 0 ? 1 : button, 0); }
    else if (!strcmp(a[0], "down")) {
      CGPoint p = here();
      CFAbsoluteTime now = CFAbsoluteTimeGetCurrent();
      button = atoi(a[1]);
      clicks = button == lastButton && now - when < 0.45 && fabs(p.x - pressed.x) < 5 && fabs(p.y - pressed.y) < 5 ? clicks + 1 : 1;
      lastButton = button; pressed = p; when = now;
      mouse(p, button, 1);
    }
    else if (!strcmp(a[0], "up")) { int b = atoi(a[1]); mouse(here(), b, 2); button = -1; }
    else if (!strcmp(a[0], "wheel")) {
      int n = a[2][0] ? atoi(a[2]) : 1, y = !strcmp(a[1], "up") ? 1 : !strcmp(a[1], "down") ? -1 : 0, x = !strcmp(a[1], "left") ? 1 : !strcmp(a[1], "right") ? -1 : 0;
      for (int i = 0; i < n; i++) { CGEventRef e = CGEventCreateScrollWheelEvent(src, kCGScrollEventUnitLine, 2, y * 3, x * 3); CGEventSetFlags(e, held); post(e); }
    } else if (!strcmp(a[0], "pad")) {
      /* (macOS counts the other way from a page: two fingers to the right, positive, show what's on the left) */
      CGEventRef e = CGEventCreateScrollWheelEvent(src, kCGScrollEventUnitPixel, 2, atoi(a[4]), atoi(a[3]));
      CGEventSetIntegerValueField(e, kCGScrollWheelEventIsContinuous, 1);
      CGEventSetIntegerValueField(e, kCGScrollWheelEventScrollPhase, phase(a[1], 0));
      CGEventSetIntegerValueField(e, kCGScrollWheelEventMomentumPhase, phase(a[2], 1));
      post(e);
    } else if (!strcmp(a[0], "zoom")) {
      /* (a gesture event as the touchpad's own, by its numbers: there's no call to make one) */
      CGEventRef e = CGEventCreate(src);
      CGEventSetDoubleValueField(e, 55, 29);
      CGEventSetDoubleValueField(e, 110, 8);
      CGEventSetDoubleValueField(e, 132, phase(a[1], 0));
      CGEventSetDoubleValueField(e, 113, atof(a[2]));
      CGEventSetLocation(e, here());
      post(e);
    } else if (!strcmp(a[0], "key")) { if (!press(a[1], 1)) out = "error unknown key"; else press(a[1], 0); }
    else if (!strcmp(a[0], "keydown") || !strcmp(a[0], "keyup")) { if (!press(a[1], a[0][3] == 'd')) out = "error unknown key"; }
    else if (!strcmp(a[0], "pos")) { CGPoint p = where(); printf("%d %d\n", (int)p.x, (int)p.y); continue; }
    else if (!strcmp(a[0], "cursor")) out = CGCursorIsVisible() ? "1" : "0";
    else if (!strcmp(a[0], "modes")) { mode(0, 0); out = ""; }
    else if (!strcmp(a[0], "mode")) { if (!mode(atoi(a[1]), atoi(a[2]))) out = "error no such mode"; }
    else if (!strcmp(a[0], "allowed")) out = CGPreflightPostEventAccess() ? "yes" : "no";
    else if (a[0][0]) out = "error unknown command";
    puts(out);
  }
  return 0;
}
