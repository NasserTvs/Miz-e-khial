package io.github.nassertvs.mizekhial;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.*;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Arrays;

public final class GameActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final String GAME = ORIGIN + "/game.html";
    private PermissionRequest pendingCamera;
    private LocalInvite invites;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WebView web = new WebView(this);
        setContentView(web);
        invites=new LocalInvite(web);
        web.addJavascriptInterface(invites,"KhialLAN");
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (ORIGIN.substring(8).equals(request.getUrl().getHost())) {
                    if ("/game.html".equals(request.getUrl().getPath())) {
                        try { return new WebResourceResponse("text/html", "UTF-8", getAssets().open("game.html")); }
                        catch (IOException ignored) { }
                    }
                    return new WebResourceResponse("text/plain","UTF-8",404,"Not found",null,new ByteArrayInputStream(new byte[0]));
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",null,new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url=request.getUrl();
                if (GAME.equals(url.toString().split("#",2)[0])) return false;
                if ("https".equals(url.getScheme()) && "nassertvs.github.io".equals(url.getHost()))
                    startActivity(new Intent(Intent.ACTION_VIEW,url));
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                if (!"appassets.androidplatform.net".equals(request.getOrigin().getHost()) ||
                    !Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
                    request.deny(); return;
                }
                if (checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)
                    request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                else {
                    if(pendingCamera!=null) pendingCamera.deny();
                    pendingCamera=request;
                    requestPermissions(new String[]{Manifest.permission.CAMERA},1);
                }
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if(request==pendingCamera) pendingCamera=null;
            }
        });
        web.loadUrl(GAME);
    }
    @Override protected void onDestroy() { invites.cancel(); super.onDestroy(); }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results) {
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==1 && pendingCamera!=null) {
            if(results.length>0 && results[0]==PackageManager.PERMISSION_GRANTED)
                pendingCamera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else pendingCamera.deny();
            pendingCamera=null;
        }
    }
}
