// Hellfire Hollow for iPhone and iPad.
// A full-screen, landscape window that runs the same game file (Game/index.html)
// as the Android and Windows apps. Saves are also kept in a file in the app's own
// folder, so they survive even if iOS clears the web storage.
import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        application.isIdleTimerDisabled = true   // the screen stays on while you play
        return true
    }

    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let c = UISceneConfiguration(name: "Default", sessionRole: session.role)
        c.delegateClass = SceneDelegate.self
        return c
    }
}

/// The game's window (newer iPhones require apps to open their windows this way).
final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession,
               options connectionOptions: UIScene.ConnectionOptions) {
        guard let ws = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: ws)
        w.backgroundColor = .black
        w.rootViewController = GameViewController()
        w.makeKeyAndVisible()
        window = w
    }
}

/// Passes messages from the game to the controller without keeping it alive forever.
final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ target: WKScriptMessageHandler) { self.target = target }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        target?.userContentController(c, didReceive: m)
    }
}

final class GameViewController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    private var web: WKWebView?
    private var saves: [String: String] = [:]
    private var writeQueued = false
    private var updateShown = false
    private lazy var saveURL: URL = {
        let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        return dir.appendingPathComponent("hellfire-saves.json")
    }()

    override var prefersStatusBarHidden: Bool { return true }
    override var prefersHomeIndicatorAutoHidden: Bool { return true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { return .all }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { return .landscape }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        loadSaves()
        buildWeb()
        NotificationCenter.default.addObserver(self, selector: #selector(flushSaves),
                                               name: UIApplication.willResignActiveNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(flushSaves),
                                               name: UIApplication.willTerminateNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(wake),
                                               name: UIApplication.didBecomeActiveNotification, object: nil)
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in self?.checkUpdate() }
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        setNeedsUpdateOfHomeIndicatorAutoHidden()
        setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
    }

    // Back from the home screen: let the game wake its sound and forget held buttons.
    @objc private func wake() {
        web?.evaluateJavaScript("window.__hhResume&&window.__hhResume()", completionHandler: nil)
    }

    // ---------- saves ----------
    private func loadSaves() {
        guard let d = try? Data(contentsOf: saveURL),
              let o = try? JSONSerialization.jsonObject(with: d, options: []) as? [String: String] else { return }
        saves = o
    }

    @objc private func flushSaves() {
        guard let d = try? JSONSerialization.data(withJSONObject: saves, options: []) else { return }
        try? d.write(to: saveURL, options: .atomic)
    }

    private func queueWrite() {
        if writeQueued { return }
        writeQueued = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak self] in
            guard let self = self else { return }
            self.writeQueued = false
            self.flushSaves()
        }
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let body = m.body as? [String: Any], let op = body["op"] as? String,
              let k = body["k"] as? String else { return }
        if op == "save" {
            saves[k] = (body["v"] as? String) ?? ""
        } else if op == "del" {
            saves.removeValue(forKey: k)
        }
        queueWrite()
    }

    // ---------- the game ----------
    private func buildWeb() {
        let old = web
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        let uc = WKUserContentController()
        uc.add(WeakHandler(self), name: "hh")
        var json = "{}"
        if let d = try? JSONSerialization.data(withJSONObject: saves, options: []), let s = String(data: d, encoding: .utf8) {
            json = s
        }
        // The game's save code (pre.js) talks to window.hhNative, the same way it does in the Windows app.
        let bridge = "window.hhNative={load:function(){return " + json + "},"
            + "save:function(k,v){try{window.webkit.messageHandlers.hh.postMessage({op:'save',k:String(k),v:String(v)})}catch(e){}},"
            + "del:function(k){try{window.webkit.messageHandlers.hh.postMessage({op:'del',k:String(k)})}catch(e){}}};"
        uc.addUserScript(WKUserScript(source: bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // No zooming, no text selection, no magnifier: taps and swipes go to the game.
        let feel = "(function(){var m=document.querySelector('meta[name=viewport]');if(!m){m=document.createElement('meta');m.name='viewport';document.head.appendChild(m)}"
            + "m.content='width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover';"
            + "var s=document.createElement('style');s.textContent='*{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:rgba(0,0,0,0)}html,body{touch-action:none;overscroll-behavior:none}';"
            + "document.head.appendChild(s);"
            // iPhones only allow sound after a tap: wake the game's sound on the first tap or key press.
            + "var u=function(){try{if(typeof AC!=='undefined'){if(!AC)AC=new(window.AudioContext||window.webkitAudioContext)();"
            + "if(AC.state!=='running')AC.resume();var b=AC.createBuffer(1,1,22050),n=AC.createBufferSource();n.buffer=b;n.connect(AC.destination);n.start(0)}}catch(e){}};"
            + "['touchend','click','keydown'].forEach(function(t){window.addEventListener(t,u,{capture:true,passive:true})})})();"
        uc.addUserScript(WKUserScript(source: feel, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        cfg.userContentController = uc

        let w = WKWebView(frame: view.bounds, configuration: cfg)
        w.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        w.isOpaque = false
        w.backgroundColor = .black
        w.scrollView.backgroundColor = .black
        w.scrollView.isScrollEnabled = false
        w.scrollView.bounces = false
        w.scrollView.contentInsetAdjustmentBehavior = .never
        w.allowsLinkPreview = false
        w.navigationDelegate = self
        w.uiDelegate = self
        view.addSubview(w)
        web = w
        if let url = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Game") {
            w.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
        }
        if let o = old {
            o.removeFromSuperview()
            o.configuration.userContentController.removeScriptMessageHandler(forName: "hh")
        }
    }

    // If iOS ever stops the game's web process (low memory), start the game again
    // instead of leaving a dark screen. Saves are kept.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        flushSaves()
        buildWeb()
    }

    // Links (if any) open in Safari instead of replacing the game.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let u = action.request.url, u.scheme == "http" || u.scheme == "https" {
            UIApplication.shared.open(u)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    // The game's own pop-up questions, shown as iPhone pop-ups.
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(a, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(a, animated: true)
    }

    // ---------- updates ----------
    // Every new build is published on GitHub. If it is newer than this app, say so.
    private func checkUpdate() {
        let stamp = Int(Date().timeIntervalSince1970)
        guard let url = URL(string: "https://github.com/wessage/hellfire-hollow/releases/latest/download/version.json?t=\(stamp)") else { return }
        URLSession.shared.dataTask(with: url) { [weak self] data, _, _ in
            guard let data = data,
                  let o = try? JSONSerialization.jsonObject(with: data, options: []) as? [String: Any],
                  let latest = (o["build"] as? NSNumber)?.intValue else { return }
            let mine = Int((Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String) ?? "0") ?? 0
            if latest <= mine { return }
            let notes = (o["notes"] as? String) ?? ""
            DispatchQueue.main.async { self?.showUpdate(latest, notes) }
        }.resume()
    }

    private func showUpdate(_ build: Int, _ notes: String) {
        if updateShown || presentedViewController != nil { return }
        updateShown = true
        let msg = notes + "\n\nTo get it: plug your iPhone into your PC and install the new Hellfire-Hollow.ipa with Sideloadly, the same way as the first time. Your saves stay."
        let a = UIAlertController(title: "Update ready (build \(build))", message: msg, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default))
        present(a, animated: true)
    }
}
