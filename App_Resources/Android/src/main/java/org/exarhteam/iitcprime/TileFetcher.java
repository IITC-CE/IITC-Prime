package org.exarhteam.iitcprime;

import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import com.modos189.webviewx.SchemeHandler;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import okhttp3.Cache;
import okhttp3.CacheControl;
import okhttp3.Call;
import okhttp3.HttpUrl;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

/**
 * Serves the tile proxy scheme from an HTTP cache that follows the server's caching headers.
 * A tile past its lifetime but within stale-while-revalidate is served at once and refreshed
 * in the background, which OkHttp does not do by itself. A cached tile is also served when
 * the network fails.
 */
public final class TileFetcher implements SchemeHandler {

    private static final Pattern STALE_WHILE_REVALIDATE =
            Pattern.compile("(?:^|[\\s,])stale-while-revalidate=(\\d+)", Pattern.CASE_INSENSITIVE);

    private final OkHttpClient client;
    private final String userAgent;
    private final String[] hosts;

    private static final class Tile {
        int code;
        String message;
        MediaType type;
        byte[] body;
    }

    public TileFetcher(File cacheDir, long maxSize, String userAgent, String[] hosts) {
        this.client = new OkHttpClient.Builder().cache(new Cache(cacheDir, maxSize)).build();
        this.userAgent = userAgent;
        this.hosts = hosts.clone();
    }

    @Override
    public WebResourceResponse handle(WebResourceRequest webRequest) {
        HttpUrl url = upstreamUrl(webRequest.getUrl().toString());
        if (url == null) return error(403, "Forbidden");
        Request request = new Request.Builder()
                .url(url)
                .header("User-Agent", userAgent)
                .build();
        Tile tile = serveCached(request);
        if (tile == null) tile = load(request);
        if (tile == null) return error(502, "Bad Gateway");
        // WebResourceResponse rejects redirects and codes outside 100-599
        if (tile.code < 100 || tile.code > 599 || (tile.code >= 300 && tile.code < 400)) {
            return error(502, "Bad Gateway");
        }
        String mimeType = tile.type != null ? tile.type.type() + "/" + tile.type.subtype() : "application/octet-stream";
        String encoding = tile.type != null && tile.type.charset() != null ? tile.type.charset().name() : null;
        // HTTP/2 has no reason phrase, and WebResourceResponse rejects an empty one
        String reason = tile.message != null && !tile.message.isEmpty() ? tile.message : (tile.code == 200 ? "OK" : "Status " + tile.code);
        Map<String, String> headers = new HashMap<>();
        headers.put("Access-Control-Allow-Origin", "*");
        return new WebResourceResponse(mimeType, encoding, tile.code, reason, headers, new ByteArrayInputStream(tile.body));
    }

    // Deletes every cached file one by one, too slow for the UI thread that calls this
    public void clear() {
        new Thread(() -> {
            try {
                client.cache().evictAll();
            } catch (IOException ignored) {
            }
        }).start();
    }

    // The https URL behind a proxy scheme URL, or null for a host outside the list
    private HttpUrl upstreamUrl(String url) {
        int separator = url.indexOf("://");
        if (separator < 0) return null;
        HttpUrl upstream = HttpUrl.parse("https" + url.substring(separator));
        if (upstream == null) return null;
        String host = upstream.host();
        for (String allowed : hosts) {
            if (host.equals(allowed) || host.endsWith("." + allowed)) return upstream;
        }
        return null;
    }

    // A fresh tile, or a stale one within stale-while-revalidate, which is then refreshed
    private Tile serveCached(Request request) {
        Response cached = cachedResponse(request, Integer.MAX_VALUE);
        if (cached == null) return null;
        if (!isStale(cached)) return readOrNull(cached);
        int window = staleWhileRevalidate(cached);
        cached.close();
        Response usable = window > 0 ? cachedResponse(request, window) : null;
        if (usable == null) return null;
        Tile tile = readOrNull(usable);
        if (tile != null) refresh(request);
        return tile;
    }

    private Tile load(Request request) {
        try {
            return read(client.newCall(request).execute());
        } catch (IOException e) {
            Response cached = cachedResponse(request, Integer.MAX_VALUE);
            return cached != null ? readOrNull(cached) : null;
        }
    }

    // A plain request revalidates the stale entry and stores the result
    private void refresh(Request request) {
        client.newCall(request).enqueue(new okhttp3.Callback() {
            @Override
            public void onResponse(Call call, Response response) {
                try (ResponseBody body = response.body()) {
                    if (body != null) body.bytes();
                } catch (IOException ignored) {
                }
            }

            @Override
            public void onFailure(Call call, IOException e) {
            }
        });
    }

    // The cached response at most maxStaleSeconds past its lifetime, or null
    private Response cachedResponse(Request request, int maxStaleSeconds) {
        CacheControl cacheOnly = new CacheControl.Builder()
                .onlyIfCached()
                .maxStale(maxStaleSeconds, TimeUnit.SECONDS)
                .build();
        try {
            Response response = client.newCall(request.newBuilder().cacheControl(cacheOnly).build()).execute();
            // 504 is OkHttp's answer when the cache cannot serve the request
            if (response.code() != 504) return response;
            response.close();
        } catch (IOException ignored) {
        }
        return null;
    }

    // OkHttp marks a cached response served past its lifetime with warning 110
    private static boolean isStale(Response response) {
        for (String warning : response.headers("Warning")) {
            if (warning.startsWith("110")) return true;
        }
        return false;
    }

    private static int staleWhileRevalidate(Response response) {
        String cacheControl = response.header("Cache-Control");
        if (cacheControl == null) return 0;
        Matcher matcher = STALE_WHILE_REVALIDATE.matcher(cacheControl);
        if (!matcher.find()) return 0;
        try {
            return Integer.parseInt(matcher.group(1));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static Tile read(Response response) throws IOException {
        try (Response closing = response) {
            ResponseBody body = closing.body();
            Tile tile = new Tile();
            tile.code = closing.code();
            tile.message = closing.message();
            tile.type = body != null ? body.contentType() : null;
            tile.body = body != null ? body.bytes() : new byte[0];
            return tile;
        }
    }

    private static Tile readOrNull(Response response) {
        try {
            return read(response);
        } catch (IOException e) {
            return null;
        }
    }

    private static WebResourceResponse error(int code, String reason) {
        return new WebResourceResponse("text/plain", null, code, reason,
                Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
    }
}
