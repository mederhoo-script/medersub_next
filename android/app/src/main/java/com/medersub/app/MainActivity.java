package com.medersub.app;

import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onBackPressed() {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;

        // Navigate back through the app's WebView history one page at a time.
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }

        // Only leave the app when there is no previous page.
        super.onBackPressed();
    }
}
