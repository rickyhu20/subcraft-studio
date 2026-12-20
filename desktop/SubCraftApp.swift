import Cocoa
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKUIDelegate, WKNavigationDelegate, WKDownloadDelegate {
    var window: NSWindow!
    var webView: WKWebView!
    var backendProcess: Process?
    var backendLogHandle: FileHandle?
    var watchdogTimer: Timer?
    var consecutivePingFailures = 0
    var isSpawningBackend = false
    var isTerminating = false
    var hasLoadedInitialWebApp = false
    let serverHost = "127.0.0.1"
    let serverPort = 8765
    var baseURL: URL { URL(string: "http://\(serverHost):\(serverPort)")! }

    func applicationDidFinishLaunching(_ notification: Notification) {
        // Prevent duplicate SubCraft Studio instances (e.g. dist/ copy vs /Applications copy) from conflicting
        let currentPID = ProcessInfo.processInfo.processIdentifier
        let bundleID = Bundle.main.bundleIdentifier ?? "org.subcraft.studio"
        let existing = NSRunningApplication.runningApplications(withBundleIdentifier: bundleID).filter {
            $0.processIdentifier != currentPID && !$0.isTerminated
        }
        if let activeOther = existing.first {
            if #available(macOS 14.0, *) {
                activeOther.activate(options: [.activateAllWindows])
            } else {
                activeOther.activate(options: [.activateAllWindows, .activateIgnoringOtherApps])
            }
            isTerminating = true
            NSApp.terminate(nil)
            return
        }

        setupMainMenu()
        setupWindowAndWebView()
        showStartupSplash(statusText: "正在启动本地音视频与双语字幕引擎…")
        ensureBackendAndLoad(forceReload: true)
        startBackendWatchdog()
    }

    func applicationDidBecomeActive(_ notification: Notification) {
        healBackendIfNeeded()
    }

    // Standard macOS app behavior: closing the window keeps the app resident in the Dock;
    // only Cmd+Q / Quit Menu / Dock Quit actually terminates the app.
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return false
    }

    // Reopen the main window immediately when clicking the Dock icon or launching again
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        showMainWindow()
        return true
    }

    // Intercept red traffic-light close button (✕) & Cmd+W: pause media audio and hide window instead of destroying WKWebView
    func windowShouldClose(_ sender: NSWindow) -> Bool {
        webView?.evaluateJavaScript(
            "document.querySelectorAll('video,audio').forEach(function(m){try{m.pause();}catch(e){}});",
            completionHandler: nil
        )
        sender.orderOut(nil)
        return false
    }

    func applicationDockMenu(_ sender: NSApplication) -> NSMenu? {
        let dockMenu = NSMenu()
        let openItem = NSMenuItem(title: "显示主窗口", action: #selector(showMainWindow), keyEquivalent: "")
        openItem.target = self
        dockMenu.addItem(openItem)
        return dockMenu
    }

    @objc private func showMainWindow() {
        guard let win = window else { return }
        if win.isMiniaturized {
            win.deminiaturize(nil)
        }
        win.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        healBackendIfNeeded()
    }

    func applicationWillTerminate(_ notification: Notification) {
        isTerminating = true
        watchdogTimer?.invalidate()
        watchdogTimer = nil
        stopManagedBackend()
    }

    // MARK: - Native macOS Menu Bar (Enables Cmd+C, Cmd+V, Cmd+Z, Cmd+Q, Cmd+R)
    private func setupMainMenu() {
        let mainMenu = NSMenu()

        // App Menu
        let appMenuItem = NSMenuItem()
        mainMenu.addItem(appMenuItem)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "关于 SubCraft Studio", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "隐藏 SubCraft Studio", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "退出 SubCraft Studio", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appMenuItem.submenu = appMenu

        // Edit Menu (Required for Cmd+V paste, Cmd+C copy, Cmd+A select all, Cmd+Z undo inside WKWebView)
        let editMenuItem = NSMenuItem()
        mainMenu.addItem(editMenuItem)
        let editMenu = NSMenu(title: "编辑")
        editMenu.addItem(withTitle: "撤销", action: Selector(("undo:")), keyEquivalent: "z")
        editMenu.addItem(withTitle: "重做", action: Selector(("redo:")), keyEquivalent: "Z")
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(withTitle: "剪切", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "复制", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "粘贴", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "全选", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editMenuItem.submenu = editMenu

        // View Menu
        let viewMenuItem = NSMenuItem()
        mainMenu.addItem(viewMenuItem)
        let viewMenu = NSMenu(title: "视图")
        let reloadItem = NSMenuItem(title: "重新加载界面", action: #selector(reloadWebView), keyEquivalent: "r")
        reloadItem.target = self
        viewMenu.addItem(reloadItem)
        let fsItem = NSMenuItem(title: "切换全屏", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        fsItem.keyEquivalentModifierMask = [.command, .control]
        viewMenu.addItem(fsItem)
        viewMenuItem.submenu = viewMenu

        // Window Menu
        let winMenuItem = NSMenuItem()
        mainMenu.addItem(winMenuItem)
        let winMenu = NSMenu(title: "窗口")
        let showItem = NSMenuItem(title: "显示主窗口", action: #selector(showMainWindow), keyEquivalent: "0")
        showItem.target = self
        winMenu.addItem(showItem)
        winMenu.addItem(NSMenuItem.separator())
        winMenu.addItem(withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        winMenu.addItem(withTitle: "关闭窗口", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        winMenuItem.submenu = winMenu

        NSApp.mainMenu = mainMenu
    }

    @objc private func reloadWebView() {
        ensureBackendAndLoad(forceReload: true)
    }

    // MARK: - Window & WKWebView Setup
    private func setupWindowAndWebView() {
        let screenRect = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        let width = min(1440.0, screenRect.width * 0.92)
        let height = min(900.0, screenRect.height * 0.90)
        let frame = NSRect(
            x: screenRect.origin.x + (screenRect.width - width) / 2.0,
            y: screenRect.origin.y + (screenRect.height - height) / 2.0,
            width: width,
            height: height
        )

        window = NSWindow(
            contentRect: frame,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "SubCraft Studio"
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.minSize = NSSize(width: 1024, height: 660)
        window.appearance = NSAppearance(named: .darkAqua)
        window.backgroundColor = NSColor(calibratedRed: 0.106, green: 0.094, blue: 0.082, alpha: 1.0)
        window.collectionBehavior = [.fullScreenPrimary]

        let config = WKWebViewConfiguration()
        config.preferences.isElementFullscreenEnabled = true
        config.mediaTypesRequiringUserActionForPlayback = []

        webView = WKWebView(frame: window.contentView!.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.uiDelegate = self
        webView.navigationDelegate = self
        webView.setValue(false, forKey: "drawsBackground")

        window.contentView?.addSubview(webView)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    private func showStartupSplash(statusText: String, isError: Bool = false) {
        let color = isError ? "#F87171" : "#A39A8E"
        let html = """
        <!DOCTYPE html>
        <html>
        <head><meta charset="utf-8"></head>
        <body style="margin:0;height:100vh;background:#1B1815;color:#F5F0EB;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;-webkit-user-select:none;">
          <div style="width:58px;height:58px;border-radius:14px;background:linear-gradient(160deg,#332613 0%,#14100A 100%);border:1px solid rgba(251,191,36,0.22);display:flex;align-items:center;justify-content:center;box-shadow:0 10px 30px rgba(0,0,0,0.45);">
            <svg width="42" height="42" viewBox="0 0 64 64" fill="none">
              <defs>
                <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#FDE047"/>
                  <stop offset="100%" stop-color="#D97706"/>
                </linearGradient>
              </defs>
              <rect x="8" y="13" width="48" height="38" rx="9" stroke="url(#g)" stroke-width="4.2"/>
              <polygon points="29,22 29,31 37,26.5" fill="url(#g)"/>
              <rect x="17" y="35.5" width="30" height="4.2" rx="2.1" fill="url(#g)"/>
              <rect x="21" y="42.5" width="22" height="3.4" rx="1.7" fill="#E5E2DC"/>
            </svg>
          </div>
          <div style="font-size:18px;font-weight:600;letter-spacing:-0.01em;">SubCraft Studio</div>
          <div style="font-size:13px;color:\(color);max-width:480px;text-align:center;line-height:1.5;">\(statusText)</div>
        </body>
        </html>
        """
        webView.loadHTMLString(html, baseURL: nil)
    }

    // MARK: - Backend Discovery & Lifecycle
    private func resolveProjectRoot() -> URL? {
        let fm = FileManager.default
        if let resURL = Bundle.main.resourceURL {
            // 1. Check bundled Resources/backend directly (portable bundle)
            if fm.fileExists(atPath: resURL.appendingPathComponent("backend/main.py").path) {
                return resURL
            }
            // 2. Check project_path.txt pointer written at build time
            let pointerFile = resURL.appendingPathComponent("project_path.txt")
            if let rawPath = try? String(contentsOf: pointerFile, encoding: .utf8) {
                let candidate = URL(fileURLWithPath: rawPath.trimmingCharacters(in: .whitespacesAndNewlines))
                if fm.fileExists(atPath: candidate.appendingPathComponent("backend/main.py").path) {
                    return candidate
                }
            }
        }
        // 3. Relative to <repo>/dist/SubCraft Studio.app
        let bundleParent = Bundle.main.bundleURL.deletingLastPathComponent()
        for candidate in [bundleParent, bundleParent.deletingLastPathComponent()] {
            if fm.fileExists(atPath: candidate.appendingPathComponent("backend/main.py").path) {
                return candidate
            }
        }
        return nil
    }

    private func checkBackendHealthy(completion: @escaping (Bool) -> Void) {
        var req = URLRequest(url: baseURL.appendingPathComponent("api/system/ping"))
        req.timeoutInterval = 4.5
        URLSession.shared.dataTask(with: req) { _, resp, _ in
            let ok = (resp as? HTTPURLResponse)?.statusCode == 200
            DispatchQueue.main.async { completion(ok) }
        }.resume()
    }

    private func ensureBackendAndLoad(forceReload: Bool = false) {
        checkBackendHealthy { [weak self] alreadyUp in
            guard let self = self else { return }
            if alreadyUp {
                if forceReload || !self.hasLoadedInitialWebApp {
                    self.hasLoadedInitialWebApp = true
                    self.webView.load(URLRequest(url: self.baseURL))
                }
                return
            }
            self.spawnBackendProcess(reloadWebView: forceReload || !self.hasLoadedInitialWebApp)
        }
    }

    private func startBackendWatchdog() {
        watchdogTimer?.invalidate()
        watchdogTimer = Timer.scheduledTimer(withTimeInterval: 5.0, repeats: true) { [weak self] _ in
            self?.healBackendIfNeeded()
        }
    }

    private func healBackendIfNeeded() {
        guard !isTerminating, !isSpawningBackend else { return }
        // Never spawn a second uvicorn if our own managed child process is still alive
        if let proc = backendProcess, proc.isRunning {
            consecutivePingFailures = 0
            return
        }
        checkBackendHealthy { [weak self] healthy in
            guard let self = self, !self.isTerminating, !self.isSpawningBackend else { return }
            if let proc = self.backendProcess, proc.isRunning {
                self.consecutivePingFailures = 0
                return
            }
            if healthy {
                self.consecutivePingFailures = 0
            } else {
                self.consecutivePingFailures += 1
                if self.consecutivePingFailures >= 2 {
                    self.consecutivePingFailures = 0
                    self.spawnBackendProcess(reloadWebView: !self.hasLoadedInitialWebApp)
                }
            }
        }
    }

    private func openBackendLogFileHandle() -> FileHandle? {
        let logPath = "/tmp/subcraft-backend.log"
        let fm = FileManager.default
        if !fm.fileExists(atPath: logPath) {
            fm.createFile(atPath: logPath, contents: nil)
        }
        let handle = FileHandle(forWritingAtPath: logPath)
        handle?.seekToEndOfFile()
        return handle
    }

    private func spawnBackendProcess(reloadWebView: Bool) {
        guard !isSpawningBackend, !isTerminating else { return }
        guard let projectRoot = resolveProjectRoot() else {
            if !hasLoadedInitialWebApp {
                showStartupSplash(
                    statusText: "未找到 SubCraft Studio 后端目录（backend/main.py）。请确认应用通过 build_macos_app.sh 构建。",
                    isError: true
                )
            }
            return
        }

        isSpawningBackend = true
        let backendDir = projectRoot.appendingPathComponent("backend")
        let venvUvicorn = backendDir.appendingPathComponent(".venv/bin/uvicorn")
        let fm = FileManager.default

        let proc = Process()
        var env = ProcessInfo.processInfo.environment
        let home = fm.homeDirectoryForCurrentUser.path
        let extraPaths = "/usr/local/bin:/opt/homebrew/bin:\(home)/.local/bin:/usr/bin:/bin"
        env["PATH"] = "\(extraPaths):\(env["PATH"] ?? "")"
        env["PYTHONUNBUFFERED"] = "1"
        proc.environment = env
        proc.currentDirectoryURL = backendDir

        if let logHandle = openBackendLogFileHandle() {
            try? backendLogHandle?.close()
            backendLogHandle = logHandle
            proc.standardOutput = logHandle
            proc.standardError = logHandle
        }

        if fm.isExecutableFile(atPath: venvUvicorn.path) {
            proc.executableURL = venvUvicorn
            proc.arguments = ["main:app", "--host", serverHost, "--port", "\(serverPort)"]
        } else {
            let uvPath = "\(home)/.local/bin/uv"
            let optUv = "/opt/homebrew/bin/uv"
            let chosenUv = fm.isExecutableFile(atPath: uvPath) ? uvPath : optUv
            if fm.isExecutableFile(atPath: chosenUv) {
                proc.executableURL = URL(fileURLWithPath: chosenUv)
                proc.arguments = ["run", "uvicorn", "main:app", "--host", serverHost, "--port", "\(serverPort)"]
            } else {
                isSpawningBackend = false
                if !hasLoadedInitialWebApp {
                    showStartupSplash(
                        statusText: "尚未初始化 Python 虚拟环境。请先在项目目录执行一次 ./start.sh 或 uv sync 完成依赖安装。",
                        isError: true
                    )
                }
                return
            }
        }

        proc.terminationHandler = { [weak self] finishedProc in
            DispatchQueue.main.async {
                guard let self = self else { return }
                if self.backendProcess === finishedProc {
                    self.backendProcess = nil
                }
                if !self.isTerminating {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) {
                        self.healBackendIfNeeded()
                    }
                }
            }
        }

        do {
            try proc.run()
            self.backendProcess = proc
            waitForBackendReady(attemptsLeft: 45, reloadWebView: reloadWebView)
        } catch {
            isSpawningBackend = false
            if !hasLoadedInitialWebApp {
                showStartupSplash(statusText: "启动本地后端引擎失败：\(error.localizedDescription)", isError: true)
            }
        }
    }

    private func waitForBackendReady(attemptsLeft: Int, reloadWebView: Bool) {
        if attemptsLeft <= 0 {
            isSpawningBackend = false
            if !hasLoadedInitialWebApp {
                showStartupSplash(statusText: "本地引擎启动超时，请检查端口 \(serverPort) 是否被其他程序占用。", isError: true)
            }
            return
        }
        checkBackendHealthy { [weak self] ready in
            guard let self = self else { return }
            if ready {
                self.isSpawningBackend = false
                if reloadWebView || !self.hasLoadedInitialWebApp {
                    self.hasLoadedInitialWebApp = true
                    self.webView.load(URLRequest(url: self.baseURL))
                }
            } else {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                    self.waitForBackendReady(attemptsLeft: attemptsLeft - 1, reloadWebView: reloadWebView)
                }
            }
        }
    }

    private func stopManagedBackend() {
        let currentPID = ProcessInfo.processInfo.processIdentifier
        let bundleID = Bundle.main.bundleIdentifier ?? "org.subcraft.studio"
        let otherInstances = NSRunningApplication.runningApplications(withBundleIdentifier: bundleID).filter {
            $0.processIdentifier != currentPID && !$0.isTerminated
        }
        // Only stop the shared backend if no other SubCraft Studio instance is still running
        if otherInstances.isEmpty {
            if let proc = backendProcess, proc.isRunning {
                proc.terminate()
            }
        }
        backendProcess = nil
        try? backendLogHandle?.close()
        backendLogHandle = nil
    }

    // MARK: - WKUIDelegate (Native File Upload Open Panel & External New-Tab Links)
    func webView(
        _ webView: WKWebView,
        runOpenPanelWith parameters: WKOpenPanelParameters,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping ([URL]?) -> Void
    ) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.beginSheetModal(for: window) { result in
            if result == .OK {
                completionHandler(panel.urls)
            } else {
                completionHandler(nil)
            }
        }
    }

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = navigationAction.request.url {
            NSWorkspace.shared.open(url)
        }
        return nil
    }

    // MARK: - WKNavigationDelegate & WKDownloadDelegate (External Links + Native Save Dialog)
    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }
        if let host = url.host, host != serverHost && host != "localhost" {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        if navigationAction.shouldPerformDownload {
            decisionHandler(.download)
            return
        }
        decisionHandler(.allow)
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationResponse: WKNavigationResponse,
        decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void
    ) {
        if let httpResp = navigationResponse.response as? HTTPURLResponse,
           let disp = httpResp.value(forHTTPHeaderField: "Content-Disposition"),
           disp.lowercased().contains("attachment") {
            decisionHandler(.download)
            return
        }
        if !navigationResponse.canShowMIMEType {
            decisionHandler(.download)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(
        _ download: WKDownload,
        decideDestinationUsing response: URLResponse,
        suggestedFilename: String,
        completionHandler: @escaping (URL?) -> Void
    ) {
        let savePanel = NSSavePanel()
        savePanel.nameFieldStringValue = suggestedFilename
        savePanel.canCreateDirectories = true
        savePanel.beginSheetModal(for: window) { result in
            if result == .OK {
                if let dest = savePanel.url, FileManager.default.fileExists(atPath: dest.path) {
                    try? FileManager.default.removeItem(at: dest)
                }
                completionHandler(savePanel.url)
            } else {
                completionHandler(nil)
            }
        }
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
