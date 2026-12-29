import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let c = UISceneConfiguration(name: nil, sessionRole: session.role)
        c.delegateClass = SceneDelegate.self
        return c
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let escena = scene as? UIWindowScene else { return }
        let v = UIWindow(windowScene: escena)
        let juego = JuegoViewController()
        v.rootViewController = juego
        v.makeKeyAndVisible()
        window = v
        juego.abrirEnlace(options.urlContexts.first?.url)
    }
    /// Enlace de invitación con la aplicación ya abierta.
    func scene(_ scene: UIScene, openURLContexts contextos: Set<UIOpenURLContext>) {
        (window?.rootViewController as? JuegoViewController)?.abrirEnlace(contextos.first?.url)
    }
    func sceneDidBecomeActive(_ scene: UIScene) { UIApplication.shared.isIdleTimerDisabled = true }
    func sceneWillResignActive(_ scene: UIScene) { UIApplication.shared.isIdleTimerDisabled = false }
}
