package com.plugin.tauri_plugin_android_webview

import android.app.Activity
import android.content.Context
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebView
import android.webkit.WebViewClient
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.roundToInt

@InvokeArg
class CommonArgs {
    var id: String = ""
}

@InvokeArg
class CreateArgs {
    var id: String = ""
    var ua: String = ""
}

@InvokeArg
class InjectArgs {
    var id: String = ""
    var code: String = ""
}

@InvokeArg
class UrlArgs {
    var id: String = ""
    var url: String = ""
}

@InvokeArg
class ShowArgs {
    var id: String = ""
    var width: Double = 0.0
    var height: Double = 0.0
    var x: Double = 0.0
    var y: Double = 0.0
}

@InvokeArg
class SetCookiesArgs {
    var url: String = ""
    var cookies: String = ""
}

@InvokeArg
class GetCookieArgs {
    var url: String = ""
}

@TauriPlugin
class WebviewPlugin(private val activity: Activity) : Plugin(activity) {
    private val webViews = ConcurrentHashMap<String, TauriWebViewManager>()

    private val rootLayout: ViewGroup
        get() = activity.findViewById(android.R.id.content)

    @Command
    fun create(invoke: Invoke) {
        // 从 Tauri 前端获取传入的 ID
        val args = invoke.parseArgs(cls = CreateArgs::class.java)

        if (!webViews.containsKey(args.id)) {
            webViews[args.id] = TauriWebViewManager(activity, rootLayout, args.ua)
        }
        invoke.resolve()
    }

    @Command
    fun show(invoke: Invoke) {
        val args = invoke.parseArgs(cls = ShowArgs::class.java)
        val manager = webViews[args.id] ?: return invoke.reject("WebView not found")

        // 假设前端传入这几个参数
        val width = args.width
        val height = args.height
        val x = args.x
        val y = args.y

        manager.show(width, height, x, y)
        invoke.resolve()
    }

    @Command
    fun loadurl(invoke: Invoke) {
        val args = invoke.parseArgs(cls = UrlArgs::class.java)

        webViews[args.id]?.loadUrl(args.url)
        invoke.resolve()
    }

    @Command
    fun hide(invoke: Invoke) {
        val args = invoke.parseArgs(cls = CommonArgs::class.java)
        webViews[args.id]?.hide()
        invoke.resolve()
    }

    @Command
    fun inject(invoke: Invoke) {
        val args = invoke.parseArgs(cls = InjectArgs::class.java)

        val manager = webViews[args.id] ?: return invoke.reject("WebView not found")

        // 异步注入，并在回调中 resolve 返回给 Tauri 前端
        manager.injectJavaScript(args.code) { result ->
            val res = app.tauri.plugin.JSObject()
            res.put("result", result ?: "null")
            invoke.resolve(res)
        }
    }

    @Command
    fun destroy(invoke: Invoke) {
        val args = invoke.parseArgs(cls = CommonArgs::class.java)
        webViews[args.id]?.destroy()
        webViews.remove(args.id)
        invoke.resolve()
    }

    @Command
    fun removeCookies(invoke: Invoke) {
        val cookiemanager = CookieManager.getInstance()
        cookiemanager.removeAllCookies(null)
        invoke.resolve()
    }

    @Command
    fun setCookies(invoke: Invoke) {
        val args = invoke.parseArgs(cls = SetCookiesArgs::class.java)
        val cookiemanager = CookieManager.getInstance()
        cookiemanager.setCookie(args.url, args.cookies)
        invoke.resolve()
    }

    @Command
    fun getCookies(invoke: Invoke) {
        val args = invoke.parseArgs(cls = GetCookieArgs::class.java)
        val cookiemanager = CookieManager.getInstance()
        val cookies = cookiemanager.getCookie(args.url)
        val res = app.tauri.plugin.JSObject()
        res.put("result", cookies)
        invoke.resolve(res)
    }
}

class TauriWebViewManager(
        private val context: Context,
        private val rootLayout: ViewGroup,
        ua: String
) {
    private var webView: WebView? = null

    init {
        initWebView(ua)
    }

    private fun initWebView(ua: String) {
        // 在 Android 中，UI 操作必须在主线程执行
        // Tauri 插件调用通常在后台线程，需要确保切换到主线程
        rootLayout.post {
            webView =
                    WebView(context).apply {
                        settings.javaScriptEnabled = true
                        settings.domStorageEnabled = true
                        settings.userAgentString = ua
                        webViewClient = WebViewClient()
                        visibility = View.GONE
                    }
            rootLayout.addView(webView)
        }
    }

    fun show(widthPx: Double, heightPx: Double, xPx: Double, yPx: Double) {
        val density: Float = context.resources.displayMetrics.density
        val widthDp = widthPx * density
        val heightDp = heightPx * density
        val xDp = xPx * density
        val yDp = yPx * density
        rootLayout.post {
            webView?.let { wv ->
                val params =
                        wv.layoutParams ?: ViewGroup.LayoutParams(widthDp.toInt(), heightDp.toInt())
                params.width = widthDp.roundToInt()
                params.height = heightDp.roundToInt()
                wv.layoutParams = params

                wv.x = xDp.toFloat()
                wv.y = yDp.toFloat()

                wv.visibility = View.VISIBLE
            }
        }
    }

    fun loadUrl(url: String) {
        rootLayout.post { webView?.loadUrl(url) }
    }

    fun hide() {
        rootLayout.post { webView?.visibility = View.GONE }
    }

    fun injectJavaScript(jsCode: String, callback: (String?) -> Unit) {
        rootLayout.post { webView?.evaluateJavascript(jsCode) { result -> callback(result) } }
    }

    fun destroy() {
        rootLayout.post {
            webView?.let { wv ->
                rootLayout.removeView(wv)
                wv.removeAllViews()
                wv.destroy()
            }
            webView = null
        }
    }
}
