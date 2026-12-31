import Foundation
import WebKit

// Gives the page its files out of the app. An address on «localhost» counts as safe, so the browser compiles the scripts and allows workers and
// the sensors; the server knows this address too, see server.js.
final class Files: NSObject, WKURLSchemeHandler {
  static let scheme = "karambol", home = URL(string: "karambol://localhost/index.html")!
  private static let kinds = ["html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8", "json": "application/json", "png": "image/png",
    "jpg": "image/jpeg", "webp": "image/webp", "glb": "model/gltf-binary", "woff2": "font/woff2", "txt": "text/plain; charset=utf-8"]
  private let root = Bundle.main.resourceURL!.appendingPathComponent("public", isDirectory: true).standardizedFileURL
  private let queue = DispatchQueue(label: "files", qos: .userInitiated, attributes: .concurrent)
  // Tasks that the page still waits for: answering one that was stopped ends the app.
  private var open = Set<ObjectIdentifier>()

  func webView(_ web: WKWebView, start task: WKURLSchemeTask) {
    let id = ObjectIdentifier(task), url = task.request.url!
    open.insert(id)
    let file = root.appendingPathComponent(url.path).standardizedFileURL
    queue.async {
      let body = file.path.hasPrefix(self.root.path + "/") ? try? Data(contentsOf: file, options: .mappedIfSafe) : nil
      let head = ["content-type": Self.kinds[file.pathExtension] ?? "application/octet-stream", "content-length": String(body?.count ?? 0), "cache-control": "no-store"]
      let answer = HTTPURLResponse(url: url, statusCode: body == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: head)!
      DispatchQueue.main.async {
        guard self.open.remove(id) != nil else { return }
        task.didReceive(answer)
        task.didReceive(body ?? Data())
        task.didFinish()
      }
    }
  }

  func webView(_ web: WKWebView, stop task: WKURLSchemeTask) {
    open.remove(ObjectIdentifier(task))
  }
}
