import UIKit
import WebKit

/// Única pantalla: el juego a pantalla completa, servido desde los archivos de la propia aplicación.
final class JuegoViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
    private var web: WKWebView!
    private var listo = false
    private var vigia: DispatchWorkItem?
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
        let carpeta = Versiones.elegir()
        vigilar()
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(ArchivosDelJuego(carpeta), forURLScheme: ArchivosDelJuego.esquema)
        c.userContentController.addUserScript(WKUserScript(source: "window.__nativa=\(Versiones.nativa);", injectionTime: .atDocumentStart, forMainFrameOnly: true))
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

    private func reabrir() {
        web.configuration.userContentController.removeAllScriptMessageHandlers()
        web.removeFromSuperview()
        abrir()
    }

    /// Una versión recién instalada tiene 20 segundos para arrancar; si no, se vuelve a la anterior.
    private func vigilar() {
        vigia?.cancel()
        guard Versiones.aPrueba else { return }
        let t = DispatchWorkItem { [weak self] in
            guard let self, Versiones.aPrueba else { return }
            if UIApplication.shared.applicationState == .active { self.reabrir() } else { self.vigilar() } // en segundo plano el juego está parado
        }
        vigia = t
        DispatchQueue.main.asyncAfter(deadline: .now() + 20, execute: t)
    }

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
        reabrir()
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
        case "instalar":
            do {
                try Versiones.instalar(b["archivos"] as? [String: String] ?? [:])
                DispatchQueue.main.async { self.reabrir() }
            } catch { decir("Movil.actualiza.fallo()") }
        case "arrancado":
            Versiones.arrancado()
            vigia?.cancel()
        case "descargar":
            UIApplication.shared.open(Versiones.descarga)
        default: break
        }
    }
}

/// Actualizaciones: el juego nuevo vive en «juego» y el de antes en «juego-anterior». Sin ellos se usa el que trae la aplicación.
private enum Versiones {
    /// Sube cuando el juego necesita algo nuevo de estos archivos. El juego lo compara con «NATIVA», en movil.js.
    static let nativa = 2
    static let descarga = URL(string: "https://github.com/anonymousQueso/infinite-dungeon-movil")!
    static let nombre = "^[a-z0-9_-]+(/[a-z0-9_-]+)*(\\.[a-z0-9]+)+$"

    private static let fm = FileManager.default
    private static let base = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    private static let juego = base.appendingPathComponent("juego", isDirectory: true)
    private static let anterior = base.appendingPathComponent("juego-anterior", isDirectory: true)
    private static let nuevo = base.appendingPathComponent("juego-nuevo", isDirectory: true)
    private static let prueba = juego.appendingPathComponent(".prueba")
    private static let intento = juego.appendingPathComponent(".intento")

    static var aPrueba: Bool { fm.fileExists(atPath: prueba.path) }

    /// Una versión recién instalada lleva la marca «.prueba» hasta que el juego dice que ha arrancado.
    /// Si al abrir ya tenía también «.intento», la vez anterior no llegó a arrancar: se vuelve atrás.
    static func elegir() -> URL {
        let propia = Bundle.main.resourceURL!.appendingPathComponent("web", isDirectory: true)
        if fm.fileExists(atPath: intento.path) {
            try? fm.removeItem(at: juego)
            try? fm.moveItem(at: anterior, to: juego)
        }
        if numero(juego) <= numero(propia) { // instalar una aplicación más nueva manda sobre lo descargado
            try? fm.removeItem(at: juego)
            try? fm.removeItem(at: anterior)
            return propia
        }
        if aPrueba { try? Data().write(to: intento) }
        return juego
    }

    static func arrancado() {
        try? fm.removeItem(at: intento)
        try? fm.removeItem(at: prueba)
    }

    /// Guarda los archivos nuevos del juego (nombre: contenido en base64).
    static func instalar(_ archivos: [String: String]) throws {
        try? fm.removeItem(at: nuevo)
        for (ruta, texto) in archivos {
            guard ruta.range(of: nombre, options: .regularExpression) != nil, let d = Data(base64Encoded: texto) else { throw CocoaError(.fileWriteInvalidFileName) }
            let f = nuevo.appendingPathComponent(ruta)
            try fm.createDirectory(at: f.deletingLastPathComponent(), withIntermediateDirectories: true)
            try d.write(to: f, options: .atomic)
        }
        guard numero(nuevo) > 0, fm.fileExists(atPath: nuevo.appendingPathComponent("index.html").path) else { throw CocoaError(.fileReadCorruptFile) }
        try Data().write(to: nuevo.appendingPathComponent(".prueba"))
        try? fm.removeItem(at: anterior)
        if fm.fileExists(atPath: juego.path) { try fm.moveItem(at: juego, to: anterior) }
        do { try fm.moveItem(at: nuevo, to: juego) } catch {
            try? fm.moveItem(at: anterior, to: juego)
            throw error
        }
    }

    /// Número de versión del juego de una carpeta.
    private static func numero(_ carpeta: URL) -> Int {
        guard let s = try? String(contentsOf: carpeta.appendingPathComponent("movil.js"), encoding: .utf8) else { return -1 }
        guard let r = s.range(of: "NUM: [0-9]{1,15},", options: .regularExpression) else { return 0 }
        return Int(s[r].dropFirst(5).dropLast()) ?? 0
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

/// Sirve la carpeta del juego: la incluida en la aplicación o la actualizada.
private final class ArchivosDelJuego: NSObject, WKURLSchemeHandler {
    static let esquema = "juego"
    private let base: URL
    init(_ carpeta: URL) { base = carpeta.standardizedFileURL }
    private let tipos = ["html": "text/html", "js": "text/javascript", "css": "text/css", "png": "image/png"]

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else { return }
        let f = base.appendingPathComponent(url.path).standardizedFileURL
        guard f.path.hasPrefix(base.path + "/"), let d = try? Data(contentsOf: f) else {
            urlSchemeTask.didReceive(HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: nil)!)
            urlSchemeTask.didFinish()
            return
        }
        let tipo = tipos[f.pathExtension] ?? "application/octet-stream"
        let cab = ["Content-Type": tipo + "; charset=utf-8", "Content-Length": String(d.count), "Cache-Control": "no-store"]
        urlSchemeTask.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: cab)!)
        urlSchemeTask.didReceive(d)
        urlSchemeTask.didFinish()
    }
    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}
}
