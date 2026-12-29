import UIKit
import WebKit

/// Única pantalla: el juego a pantalla completa, servido desde los archivos de la propia aplicación.
final class JuegoViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
    private var web: WKWebView!
    private var listo = false
    /// Sala a la que lleva el enlace con el que se ha abierto la aplicación.
    private var sala = ""
    private let fondo = UIColor(red: 7 / 255, green: 5 / 255, blue: 11 / 255, alpha: 1)
    private let suave = UIImpactFeedbackGenerator(style: .light)
    private let medio = UIImpactFeedbackGenerator(style: .medium)
    private let fuerte = UIImpactFeedbackGenerator(style: .heavy)

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = fondo
        abrir()
    }

    private func abrir() {
        listo = false
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(ArchivosDelJuego(), forURLScheme: ArchivosDelJuego.esquema)
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        c.userContentController.add(MensajesSinCiclo(self), name: "app")
        // La copia de la partida llega al juego antes de que arranque.
        if let d = try? Data(contentsOf: Self.copia), let s = String(data: d, encoding: .utf8),
           let j = try? JSONSerialization.data(withJSONObject: [s]), let texto = String(data: j, encoding: .utf8) {
            c.userContentController.addUserScript(WKUserScript(source: "window.__copia=\(texto)[0];", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        web = WKWebView(frame: view.bounds, configuration: c)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.isOpaque = false
        web.backgroundColor = fondo
        web.scrollView.backgroundColor = fondo
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsLinkPreview = false
        web.navigationDelegate = self
        #if DEBUG
        if #available(iOS 16.4, *) { web.isInspectable = true }
        #endif
        view.addSubview(web)
        web.load(URLRequest(url: URL(string: "\(ArchivosDelJuego.esquema)://local/index.html")!))
    }

    private func decir(_ js: String) { web?.evaluateJavaScript(js) }

    /// Enlaces de invitación: infinitedungeon://sala/CODIGO
    func abrirEnlace(_ url: URL?) {
        guard let url, url.scheme == "infinitedungeon", url.host == "sala" else { return }
        let id = url.lastPathComponent
        guard id.range(of: "^[A-Za-z0-9_-]{1,80}$", options: .regularExpression) != nil else { return }
        sala = id
        if listo { entrarEnSala() }
    }

    private func entrarEnSala() {
        guard !sala.isEmpty else { return }
        decir("window.Movil&&Movil.invitar('\(sala)')")
        sala = ""
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        listo = true
        entrarEnSala()
    }

    /// El juego nunca navega a otra página.
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(navigationAction.request.url?.scheme == ArchivosDelJuego.esquema ? .allow : .cancel)
    }

    /// Si el sistema cierra el proceso web por memoria, se abre de nuevo con la partida guardada.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.configuration.userContentController.removeAllScriptMessageHandlers()
        webView.removeFromSuperview()
        abrir()
    }

    // MARK: Lo que el juego puede pedir al teléfono

    private static let copia: URL = {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d.appendingPathComponent("partida.json")
    }()

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let b = message.body as? [String: Any], let t = b["t"] as? String else { return }
        switch t {
        case "guardar":
            if let s = b["s"] as? String { try? Data(s.utf8).write(to: Self.copia, options: .atomic) }
        case "vibrar":
            let f = (b["f"] as? NSNumber)?.intValue ?? 120
            (f < 100 ? suave : f < 180 ? medio : fuerte).impactOccurred()
        case "portapapeles":
            if let s = b["s"] as? String { UIPasteboard.general.string = s }
        default: break
        }
    }
}

/// WKUserContentController retiene a quien escucha: este intermediario evita la fuga.
private final class MensajesSinCiclo: NSObject, WKScriptMessageHandler {
    private weak var destino: WKScriptMessageHandler?
    init(_ d: WKScriptMessageHandler) { destino = d }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        destino?.userContentController(userContentController, didReceive: message)
    }
}

/// Sirve la carpeta «web» incluida en la aplicación.
private final class ArchivosDelJuego: NSObject, WKURLSchemeHandler {
    static let esquema = "juego"
    private let tipos = ["html": "text/html", "js": "text/javascript", "css": "text/css", "png": "image/png"]

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url, let base = Bundle.main.resourceURL?.appendingPathComponent("web").standardizedFileURL else { return }
        let f = base.appendingPathComponent(url.path).standardizedFileURL
        guard f.path.hasPrefix(base.path + "/"), let d = try? Data(contentsOf: f) else {
            urlSchemeTask.didReceive(HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: nil)!)
            urlSchemeTask.didFinish()
            return
        }
        let tipo = tipos[f.pathExtension] ?? "application/octet-stream"
        let cab = ["Content-Type": tipo + "; charset=utf-8", "Content-Length": String(d.count)]
        urlSchemeTask.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: cab)!)
        urlSchemeTask.didReceive(d)
        urlSchemeTask.didFinish()
    }
    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}
}
