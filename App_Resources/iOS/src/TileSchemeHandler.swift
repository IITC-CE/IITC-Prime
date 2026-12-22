import Foundation
import WebKit

/// Serves the tile proxy scheme from a URLCache that follows the server's caching headers.
/// URLCache does not serve within stale-while-revalidate, so the cached copy is read first:
/// a tile within that window is served at once and refreshed in the background. A cached
/// tile is also served when the network fails.
@objc(TileSchemeHandler)
public class TileSchemeHandler: NSObject, WKURLSchemeHandler {
    private enum CacheState { case fresh, staleWhileRevalidate, stale }

    private static let httpDate: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = TimeZone(identifier: "GMT")
        formatter.dateFormat = "EEE, dd MMM yyyy HH:mm:ss zzz"
        return formatter
    }()

    private let cache: URLCache
    private let session: URLSession
    private let userAgent: String
    private let hosts: [String]
    // Only on the main queue: WebKit calls start and stop there, and the session completes there
    private var running: [ObjectIdentifier: URLSessionDataTask] = [:]

    @objc public init(cacheDirectory: URL, capacity: Int, userAgent: String, hosts: [String]) {
        cache = URLCache(memoryCapacity: 8 * 1024 * 1024, diskCapacity: capacity, directory: cacheDirectory)
        let configuration = URLSessionConfiguration.default
        configuration.urlCache = cache
        configuration.requestCachePolicy = .useProtocolCachePolicy
        // WebKit runs every call on a scheme task on the main thread anyway
        session = URLSession(configuration: configuration, delegate: nil, delegateQueue: .main)
        self.userAgent = userAgent
        self.hosts = hosts
        super.init()
    }

    @objc public func clear() {
        cache.removeAllCachedResponses()
    }

    public func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = upstreamURL(task.request.url) else {
            respond(task, status: 403, contentType: "text/plain", data: nil)
            return
        }
        let key = ObjectIdentifier(task)
        let lookup = session.dataTask(with: request(url, .returnCacheDataDontLoad)) { [weak self] data, response, error in
            guard let self, self.running[key] != nil else { return }
            var cached: (HTTPURLResponse, Data)?
            if error == nil, let response = response as? HTTPURLResponse, let data {
                cached = (response, data)
                let state = self.cacheState(response, now: Date())
                if state != .stale {
                    self.running[key] = nil
                    self.respond(task, response, data)
                    if state == .staleWhileRevalidate {
                        self.session.dataTask(with: self.request(url, .useProtocolCachePolicy)) { _, _, _ in }.resume()
                    }
                    return
                }
            }
            self.load(task, key, url, fallback: cached)
        }
        running[key] = lookup
        lookup.resume()
    }

    public func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        running.removeValue(forKey: ObjectIdentifier(task))?.cancel()
    }

    private func load(_ task: WKURLSchemeTask, _ key: ObjectIdentifier, _ url: URL, fallback: (HTTPURLResponse, Data)?) {
        let dataTask = session.dataTask(with: request(url, .useProtocolCachePolicy)) { [weak self] data, response, error in
            guard let self, self.running.removeValue(forKey: key) != nil else { return }
            if error == nil, let response = response as? HTTPURLResponse {
                self.respond(task, response, data ?? Data())
            } else if let fallback {
                self.respond(task, fallback.0, fallback.1)
            } else {
                task.didFailWithError(error ?? URLError(.unknown))
            }
        }
        running[key] = dataTask
        dataTask.resume()
    }

    private func request(_ url: URL, _ cachePolicy: URLRequest.CachePolicy) -> URLRequest {
        var request = URLRequest(url: url, cachePolicy: cachePolicy)
        request.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        return request
    }

    // The https URL behind a proxy scheme URL, or nil for a host outside the list
    private func upstreamURL(_ url: URL?) -> URL? {
        guard let url, var components = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return nil }
        components.scheme = "https"
        guard let host = components.host?.lowercased(),
              hosts.contains(where: { host == $0 || host.hasSuffix("." + $0) }) else { return nil }
        return components.url
    }

    private func respond(_ task: WKURLSchemeTask, _ response: HTTPURLResponse, _ data: Data) {
        respond(task, status: response.statusCode, contentType: response.value(forHTTPHeaderField: "Content-Type"), data: data)
    }

    private func respond(_ task: WKURLSchemeTask, status: Int, contentType: String?, data: Data?) {
        let headers = [
            "Content-Type": contentType ?? "application/octet-stream",
            "Access-Control-Allow-Origin": "*",
        ]
        guard let url = task.request.url,
              let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers) else {
            task.didFailWithError(URLError(.badURL))
            return
        }
        task.didReceive(response)
        if let data, !data.isEmpty { task.didReceive(data) }
        task.didFinish()
    }

    private func cacheState(_ response: HTTPURLResponse, now: Date) -> CacheState {
        var directives: [String: String] = [:]
        for part in (response.value(forHTTPHeaderField: "Cache-Control") ?? "").lowercased().split(separator: ",") {
            let pair = part.split(separator: "=", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespaces) }
            guard let name = pair.first else { continue }
            directives[name] = pair.count > 1 ? pair[1] : ""
        }
        let seconds = { (name: String) in directives[name].flatMap { Double($0) } }
        guard directives["no-cache"] == nil, directives["no-store"] == nil,
              let dateValue = response.value(forHTTPHeaderField: "Date"),
              let date = Self.httpDate.date(from: dateValue) else { return .stale }

        var lifetime = seconds("max-age")
        if lifetime == nil, let expires = response.value(forHTTPHeaderField: "Expires") {
            lifetime = Self.httpDate.date(from: expires).map { $0.timeIntervalSince(date) } ?? 0
        }
        guard let lifetime else { return .stale }

        // CDNs set Date when they serve and Age to the time held there. The exact RFC 9111 age
        // needs the receive time, which URLCache does not expose; where Date is the origin's
        // instead, the sum only makes the tile revalidate early.
        let age = max(0, now.timeIntervalSince(date)) + (response.value(forHTTPHeaderField: "Age").flatMap { Double($0) } ?? 0)
        if age < lifetime { return .fresh }
        let window = directives["must-revalidate"] != nil ? 0 : seconds("stale-while-revalidate") ?? 0
        return age < lifetime + window ? .staleWhileRevalidate : .stale
    }
}
