// The window of the game on a Mac. The game itself runs in the program `server` beside this one, a WKWebView shows its page.
import AppKit
import WebKit

let env = ProcessInfo.processInfo.environment
// For tests: a small mute window that does not come to the front and leaves the player's size and place alone.
let quiet = env["QUIET"] != nil
// The language of the page, see public/client/lang.js; before it has ever been seen, that of the system.
var russian = UserDefaults.standard.object(forKey: "russian") as? Bool ?? Locale.preferredLanguages.contains { $0.range(of: #"^(ru|uk|be|kk|ky|uz|tg|tk|az|hy|ka)\b"#, options: .regularExpression) != nil }
func say(_ ru: String, _ en: String) -> String { russian ? ru : en }
let name = Bundle.main.object(forInfoDictionaryKey: "CFBundleName") as? String ?? ""

final class GameWindow: NSWindow {
  // A key that neither the page nor a menu takes ends here, and AppKit would beep.
  override func noResponder(for s: Selector) { if s != #selector(NSResponder.keyDown(with:)) { super.noResponder(for: s) } }
  // Escape is the menu of the game.
  override func cancelOperation(_ sender: Any?) {}
}

final class App: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandler {
  let child = Process(), life = Pipe(), out = Pipe()
  var window: GameWindow!, web: WKWebView!, home: URL?, heard = "", failed = false, quitting = false
  var running: NSObjectProtocol?, racing: NSObjectProtocol?

  func applicationDidFinishLaunching(_ n: Notification) {
    // Friends may race in a room of this computer while the window is hidden.
    running = ProcessInfo.processInfo.beginActivity(options: [.userInitiatedAllowingIdleSystemSleep, .latencyCritical], reason: "Rooms")
    menu(); open(); start()
  }

  // MARK: the window

  // The whole screen belongs to the window of the program, not to an element of the page: there Escape would leave it instead of opening the menu.
  let script = """
    (() => {
      const post = m => webkit.messageHandlers.shell.postMessage(m);
      let whole = false, race = false;
      Object.defineProperty(Document.prototype, 'fullscreenElement', { get: () => whole ? document.documentElement : null });
      Element.prototype.requestFullscreen = async () => { if (!whole) post('whole'); };
      Document.prototype.exitFullscreen = async () => { if (whole) post('whole'); };
      globalThis.shellWhole = on => { if (on !== whole) { whole = on; document.dispatchEvent(new Event('fullscreenchange')); } };
      addEventListener('contextmenu', e => e.target.closest?.('input') || e.preventDefault());
      setInterval(() => { const now = !!globalThis.karambol?.race; if (now !== race) post((race = now) ? 'race' : 'rest'); }, 1000);
    })();
    """
  func open() {
    let c = WKWebViewConfiguration()
    c.mediaTypesRequiringUserActionForPlayback = []
    c.applicationNameForUserAgent = "Version/27.0 Safari/605.1.15"
    c.userContentController.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    c.userContentController.add(self, name: "shell")
    unlimited(c.preferences)
    let screen = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1280, height: 800)
    window = GameWindow(contentRect: screen, styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
    window.title = name; window.backgroundColor = .black; window.appearance = NSAppearance(named: .darkAqua)
    window.isReleasedWhenClosed = false; window.isRestorable = false; window.tabbingMode = .disallowed
    window.collectionBehavior = .fullScreenPrimary; window.minSize = NSSize(width: 640, height: 400); window.delegate = self
    window.setFrame(quiet ? NSRect(x: screen.minX, y: screen.minY, width: 640, height: 400) : screen, display: false)
    if !quiet { window.setFrameUsingName("game"); window.setFrameAutosaveName("game") }
    web = WKWebView(frame: .zero, configuration: c); web.navigationDelegate = self; web.uiDelegate = self
    web.underPageBackgroundColor = .black
    window.contentView = web; window.makeFirstResponder(web)
    // Shown for the first time a window is moved to the middle by macOS: it goes back to its place.
    let place = window.frame
    if quiet { mute(); window.orderFrontRegardless() } else { window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true) }
    window.setFrame(place, display: true)
  }
  // WKWebView draws at most 60 pictures a second, and no public call lifts that (WebKit bug 294338). Each step asks first whether it is still there.
  func unlimited(_ p: WKPreferences) {
    let list = NSSelectorFromString("_features"), set = NSSelectorFromString("_setEnabled:forFeature:"), key = NSSelectorFromString("key"), kind: AnyObject = WKPreferences.self
    guard kind.responds(to: list), p.responds(to: set), let all = kind.perform(list)?.takeUnretainedValue() as? [NSObject],
      let limit = all.first(where: { $0.responds(to: key) && $0.value(forKey: "key") as? String == "PreferPageRenderingUpdatesNear60FPSEnabled" }) else { return }
    typealias Call = @convention(c) (AnyObject, Selector, Bool, AnyObject) -> Void
    unsafeBitCast(p.method(for: set), to: Call.self)(p, set, false, limit)
  }
  func mute() {
    let set = NSSelectorFromString("_setPageMuted:"); guard web.responds(to: set) else { exit(1) }
    typealias Call = @convention(c) (AnyObject, Selector, UInt) -> Void
    unsafeBitCast(web.method(for: set), to: Call.self)(web, set, 1)
  }
  func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
    switch m.body as? String {
    case "whole": window.toggleFullScreen(nil)
    case "race": awake(true)
    case "rest": awake(false)
    default: break
    }
  }
  func awake(_ on: Bool) {
    if let r = racing { ProcessInfo.processInfo.endActivity(r); racing = nil }
    if on { racing = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .idleDisplaySleepDisabled], reason: "Race") }
  }
  func tellWhole() { web.evaluateJavaScript("globalThis.shellWhole?.(\(window.styleMask.contains(.fullScreen)))") }
  func windowDidEnterFullScreen(_ n: Notification) { tellWhole() }
  func windowDidExitFullScreen(_ n: Notification) { tellWhole() }

  // MARK: the program with the game

  func start() {
    child.executableURL = Bundle.main.bundleURL.appendingPathComponent("Contents/MacOS/server")
    child.environment = env.merging(["RACER_APP": "1", "NO_OPEN": "1"]) { $1 }
    child.standardInput = life; child.standardOutput = out
    out.fileHandleForReading.readabilityHandler = { h in
      let d = h.availableData; if d.isEmpty { h.readabilityHandler = nil; return }
      DispatchQueue.main.async { self.hear(String(decoding: d, as: UTF8.self)) }
    }
    child.terminationHandler = { p in DispatchQueue.main.async { self.ended(p.terminationStatus) } }
    do { try child.run() } catch { fail() }
    DispatchQueue.main.asyncAfter(deadline: .now() + 40) { if self.home == nil { self.fail() } }
  }
  func hear(_ s: String) {
    guard home == nil else { return }; heard += s
    guard let r = heard.range(of: #"http://localhost:\d+"#, options: .regularExpression), heard[r.upperBound...].contains("\n") else { return }
    home = URL(string: String(heard[r])); web.load(URLRequest(url: home!))
  }
  // It leaves in peace when another copy of the game has its place: the page of that one stays in the window.
  func ended(_ status: Int32, tries: Int = 6) {
    // The helper of an internet link is in its group and would live on when it has died.
    kill(-child.processIdentifier, SIGTERM)
    if quitting { return }
    guard status == 0, let home, tries > 0 else { return fail() }
    request(home, "health") { text in
      if text == nil { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self.ended(status, tries: tries - 1) } }
    }
  }
  func request(_ home: URL, _ word: String, then: @escaping (String?) -> Void) {
    let r = URLRequest(url: home.appendingPathComponent(word), cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 2)
    URLSession.shared.dataTask(with: r) { d, _, _ in DispatchQueue.main.async { then(d.map { String(decoding: $0, as: UTF8.self) }) } }.resume()
  }
  func fail() {
    if failed || quitting { return }; failed = true
    if let s = window.attachedSheet { window.endSheet(s) }
    window.deminiaturize(nil); NSApp.requestUserAttention(.criticalRequest)
    ask(home == nil ? say("Игра не запустилась", "The game did not start") : say("Игра остановилась", "The game has stopped"),
      home == nil ? say("Закройте её и откройте ещё раз. Если не поможет, перезагрузите компьютер.", "Close it and open it again. If that does not help, restart the computer.")
        : say("Закройте её и откройте снова.", "Close it and open it again."), [say("Закрыть игру", "Close the game")]) { _ in NSApp.terminate(nil) }
  }
  func ask(_ title: String, _ text: String, _ buttons: [String], then: @escaping (Int) -> Void) {
    let a = NSAlert(); a.messageText = title; a.informativeText = text; buttons.forEach { a.addButton(withTitle: $0) }
    a.beginSheetModal(for: window) { r in then(r.rawValue - NSApplication.ModalResponse.alertFirstButtonReturn.rawValue) }
  }

  // MARK: the end

  func windowShouldClose(_ w: NSWindow) -> Bool { NSApp.terminate(nil); return false }
  func applicationShouldTerminate(_ a: NSApplication) -> NSApplication.TerminateReply {
    guard !failed, !quitting, let home else { return .terminateNow }
    let answer = { (leave: Bool) in self.quitting = leave; a.reply(toApplicationShouldTerminate: leave) }
    request(home, "guests") { text in
      if Int(text ?? "") ?? 0 == 0 || self.failed { return answer(true) }
      self.ask(say("Друзья ещё в комнате", "Friends are still in the room"), say("Если закрыть игру, их гонка прервётся.", "If you close the game, their race ends."),
        [say("Остаться", "Stay"), say("Закрыть игру", "Close the game")]) { answer($0 != 0) }
    }
    return .terminateLater
  }
  func applicationWillTerminate(_ n: Notification) { quitting = true; if child.isRunning { child.terminate() } }

  // MARK: the page

  // What leads out of the game opens in the browser, and so does a file to download.
  func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    if a.shouldPerformDownload, a.request.url?.scheme == "blob" { return decisionHandler(.download) }
    guard let u = a.request.url, u.host != home?.host || u.port != home?.port || a.shouldPerformDownload, u.scheme != "about", u.scheme != "blob" else { return decisionHandler(.allow) }
    outside(u); decisionHandler(.cancel)
  }
  func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
    if let u = a.request.url { outside(u) }; return nil
  }
  // A moment of driving that the program could not keep.
  func webView(_ w: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
  func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename f: String, completionHandler: @escaping (URL?) -> Void) {
    let p = NSSavePanel(); p.nameFieldStringValue = f
    p.beginSheetModal(for: window) { ok in
      // The panel has asked already whether to replace a file; WebKit refuses to.
      if ok == .OK, let u = p.url { try? FileManager.default.removeItem(at: u) }
      completionHandler(ok == .OK ? p.url : nil)
    }
  }
  func outside(_ u: URL) { if ["http", "https", "mailto"].contains(u.scheme) { NSWorkspace.shared.open(u) } }
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
    awake(false); tellWhole()
    w.evaluateJavaScript("document.documentElement.lang") { l, _ in
      guard let l = l as? String, (l == "ru") != russian else { return }
      russian = l == "ru"; UserDefaults.standard.set(russian, forKey: "russian"); self.menu()
    }
  }
  func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }

  func menu() {
    let bar = NSMenu()
    func add(_ title: String, _ items: [(String, Selector, String, NSEvent.ModifierFlags)?]) {
      let m = NSMenu(title: title), i = NSMenuItem(); i.submenu = m; bar.addItem(i)
      for e in items { if let (t, s, k, f) = e { m.addItem(withTitle: t, action: s, keyEquivalent: k).keyEquivalentModifierMask = f } else { m.addItem(.separator()) } }
    }
    add(name, [
      (say("О программе", "About") + " " + name, #selector(NSApplication.orderFrontStandardAboutPanel(_:)), "", []), nil,
      (say("Скрыть", "Hide") + " " + name, #selector(NSApplication.hide(_:)), "h", .command), nil,
      (say("Завершить", "Quit") + " " + name, #selector(NSApplication.terminate(_:)), "q", .command)])
    add(say("Правка", "Edit"), [
      (say("Вырезать", "Cut"), #selector(NSText.cut(_:)), "x", .command), (say("Скопировать", "Copy"), #selector(NSText.copy(_:)), "c", .command),
      (say("Вставить", "Paste"), #selector(NSText.paste(_:)), "v", .command), (say("Выбрать все", "Select All"), #selector(NSText.selectAll(_:)), "a", .command)])
    // No Close with Cmd-W: W is the throttle and Command lies beside the space bar.
    add(say("Окно", "Window"), [
      (say("Свернуть", "Minimise"), #selector(NSWindow.performMiniaturize(_:)), "m", .command),
      (say("Во весь экран", "Full Screen"), #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
    NSApp.mainMenu = bar
  }
}

// macOS adds dictation and emoji to the Edit menu.
UserDefaults.standard.register(defaults: ["NSDisabledDictationMenuItem": true, "NSDisabledCharacterPaletteMenuItem": true])
let app = NSApplication.shared, me = App()
app.delegate = me; app.setActivationPolicy(quiet ? .accessory : .regular); app.run()
