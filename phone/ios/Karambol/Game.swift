import UIKit
import WebKit

// The whole screen with the game in it. The game is the same page that a computer shows (public/); what a page cannot do on a phone it asks for
// here, see client/phone.js.
final class Game: UIViewController, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
  private var web: WKWebView!
  private let tap = UIImpactFeedbackGenerator(style: .light), blow = UIImpactFeedbackGenerator(style: .heavy)

  override var prefersStatusBarHidden: Bool { true }
  // The first swipe from an edge belongs to the race; a second one leaves the game.
  override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }
  override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }

  override func loadView() {
    let set = WKWebViewConfiguration()
    set.setURLSchemeHandler(Files(), forURLScheme: Files.scheme)
    set.mediaTypesRequiringUserActionForPlayback = []
    set.allowsInlineMediaPlayback = true
    set.userContentController.add(self, name: "karambolHand")
    web = WKWebView(frame: .zero, configuration: set)
    web.navigationDelegate = self
    web.uiDelegate = self
    web.isOpaque = false
    web.backgroundColor = UIColor(red: 12 / 255, green: 13 / 255, blue: 15 / 255, alpha: 1)
    web.scrollView.contentInsetAdjustmentBehavior = .never
    web.scrollView.bounces = false
    #if DEBUG
    web.isInspectable = true
    #endif
    view = web
  }

  override func viewDidLoad() {
    super.viewDidLoad()
    // The player looks at a message or at the switches of the phone: the page itself does not notice that something lies on it.
    NotificationCenter.default.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
      self?.web.evaluateJavaScript("globalThis.karambolAway?.()")
    }
    web.load(URLRequest(url: Files.home))
  }

  func userContentController(_ all: WKUserContentController, didReceive m: WKScriptMessage) {
    guard let t = m.body as? String, let q = try? JSONSerialization.jsonObject(with: Data(t.utf8)) as? [String: Any], let k = q["k"] as? String else { return }
    switch k {
    case "buzz":
      let force = (q["force"] as? NSNumber)?.doubleValue ?? 0
      (force < 0.3 ? tap : blow).impactOccurred(intensity: max(0.3, min(1, force < 0.3 ? force * 3 : force)))
    case "near":
      DispatchQueue.global(qos: .userInitiated).async {
        let all = Nets.near()
        DispatchQueue.main.async { self.answer("near", all) }
      }
    case "doing":
      UIApplication.shared.isIdleTimerDisabled = q["stay"] as? Bool ?? true
    default:
      break
    }
  }

  private func answer(_ k: String, _ v: [String]) {
    guard let d = try? JSONSerialization.data(withJSONObject: v), let s = String(data: d, encoding: .utf8) else { return }
    web.evaluateJavaScript("karambolHear('\(k)', \(s))")
  }

  // Only the page of the game lives here. The hand it is lent must not reach another one, so every link opens in the browser of the phone.
  func webView(_ web: WKWebView, decidePolicyFor go: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    guard let url = go.request.url, url.scheme != Files.scheme else { return decisionHandler(.allow) }
    decisionHandler(.cancel)
    if ["http", "https"].contains(url.scheme) { UIApplication.shared.open(url) }
  }

  // The player has chosen to steer by tilting the phone.
  func webView(_ web: WKWebView, requestDeviceOrientationAndMotionPermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
    decisionHandler(.grant)
  }

  // The system may end the process of the page when memory is short. The address of the page holds the code of the room: the player comes back to it.
  func webViewWebContentProcessDidTerminate(_ web: WKWebView) {
    web.load(URLRequest(url: web.url.flatMap { $0.scheme == Files.scheme ? $0 : nil } ?? Files.home))
  }
}
