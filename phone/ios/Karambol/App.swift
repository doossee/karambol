import UIKit

@main
final class App: UIResponder, UIApplicationDelegate {
  func application(_ app: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
    let set = UISceneConfiguration(name: nil, sessionRole: session.role)
    set.delegateClass = Scene.self
    return set
  }
}

final class Scene: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
    // A television gets a scene of its own; left empty, it shows what the phone shows.
    guard let scene = scene as? UIWindowScene, session.role == .windowApplication else { return }
    let w = UIWindow(windowScene: scene)
    w.rootViewController = Game()
    w.makeKeyAndVisible()
    window = w
  }
}
