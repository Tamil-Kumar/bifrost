/* Whether fingers are on the touchpad, for Bifrost's two-finger swipes on a Mac (src/main/touchpad.js starts it). macOS says
   it with the scrolling: fingers down, moving, lifted, and then the coasting it adds itself. Chromium passes the scrolling on
   without that, so this small program listens for it, and says a line each time it changes: "fingers 2" when they're down,
   "fingers 0" once they've lifted ("touchpads 1" as it starts, as the Windows one does).
   It hears scrolling only while the program that started it is the one in front, and ends with it (its input closes).
     clang -O2 -fobjc-arc -arch arm64 -arch x86_64 -mmacosx-version-min=13.0 -framework AppKit -o touchpad-mac touchpad.m */
#import <AppKit/AppKit.h>

static id listening;

static void say(int fingers) {
  static int last = -1;
  if (fingers == last) return;
  last = fingers;
  printf("fingers %d\n", fingers);
}

static void follow(void) {
  BOOL front = NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier == getppid();
  if (front && !listening) {
    listening = [NSEvent addGlobalMonitorForEventsMatchingMask:NSEventMaskScrollWheel handler:^(NSEvent *e) {
      if (e.phase & (NSEventPhaseMayBegin | NSEventPhaseBegan | NSEventPhaseChanged | NSEventPhaseStationary)) say(2);
      else if ((e.phase & (NSEventPhaseEnded | NSEventPhaseCancelled)) || e.momentumPhase != NSEventPhaseNone) say(0);
    }];
  } else if (!front && listening) {
    [NSEvent removeMonitor:listening];
    listening = nil;
    say(0);
  }
}

int main(void) {
  @autoreleasepool {
    NSApplication *app = NSApplication.sharedApplication;
    app.activationPolicy = NSApplicationActivationPolicyProhibited;
    setvbuf(stdout, NULL, _IOLBF, 0);
    puts("touchpads 1");
    [NSWorkspace.sharedWorkspace.notificationCenter addObserverForName:NSWorkspaceDidActivateApplicationNotification object:nil queue:nil usingBlock:^(NSNotification *n) { follow(); }];
    follow();
    dispatch_source_t input = dispatch_source_create(DISPATCH_SOURCE_TYPE_READ, STDIN_FILENO, 0, dispatch_get_main_queue());
    dispatch_source_set_event_handler(input, ^{ char b[64]; if (read(STDIN_FILENO, b, sizeof b) <= 0) exit(0); });
    dispatch_resume(input);
    [app run];
  }
  return 0;
}
