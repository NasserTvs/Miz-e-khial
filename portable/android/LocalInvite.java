package io.github.nassertvs.mizekhial;

import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.util.Base64;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.ByteBuffer;
import java.security.SecureRandom;
import java.util.*;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Single-use invitation, served only on a private IPv4 LAN interface. */
final class LocalInvite {
    private final WebView web;
    private final SecureRandom rng = new SecureRandom();
    private ServerSocket listener;
    LocalInvite(WebView web) { this.web = web; }
    private static InetAddress lanAddress() throws IOException {
        InetAddress fallback = null;
        for (NetworkInterface nic : Collections.list(NetworkInterface.getNetworkInterfaces())) {
            if (!nic.isUp() || nic.isLoopback() || nic.isPointToPoint()) continue;
            String name = nic.getName();
            if (name.matches("(?i)(rmnet|tun|ccmni|v4-rmnet).*")) continue;
            for (InetAddress ip : Collections.list(nic.getInetAddresses())) {
                if (!(ip instanceof Inet4Address) || !ip.isSiteLocalAddress()) continue;
                if (name.matches("(?i)(ap|swlan|wlan|wifi|eth|softap).*")) return ip;
                fallback = ip;
            }
        }
        if (fallback == null) throw new IOException();
        return fallback;
    }
    private static final int FLAGS = Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP;
    private static byte[] token(String code) throws IOException {
        if (!code.matches("M[0-9A-Za-z_-]{30}")) throw new IOException();
        byte[] raw = Base64.decode(code.substring(1), FLAGS);
        if (raw.length != 22) throw new IOException();
        return raw;
    }
    private static Socket dial(byte[] raw) throws IOException {
        InetAddress ip = InetAddress.getByAddress(Arrays.copyOf(raw,4));
        int port = ByteBuffer.wrap(raw,4,2).getShort() & 65535;
        if (!ip.isSiteLocalAddress() || port < 1024) throw new IOException();
        Socket socket = new Socket();
        try { socket.connect(new InetSocketAddress(ip,port),3000); socket.setSoTimeout(3500); return socket; }
        catch (IOException e) { socket.close(); throw e; }
    }
    private byte[] crypt(byte[] raw, byte[] iv, int mode, byte[] data) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(mode,new SecretKeySpec(raw,6,16,"AES"),new GCMParameterSpec(128,iv));
        return cipher.doFinal(data);
    }
    private void write(Socket s,byte[] raw,String message) throws Exception {
        byte[] iv=new byte[12]; rng.nextBytes(iv);
        byte[] bytes=crypt(raw,iv,Cipher.ENCRYPT_MODE,message.getBytes("UTF-8"));
        if(bytes.length>20000) throw new IOException();
        DataOutputStream out=new DataOutputStream(s.getOutputStream());
        out.writeShort(bytes.length); out.write(iv); out.write(bytes); out.flush();
    }
    private String read(Socket s,byte[] raw) throws Exception {
        DataInputStream in=new DataInputStream(s.getInputStream());
        int n=in.readUnsignedShort();
        if(n<16 || n>20000) throw new IOException();
        byte[] iv=new byte[12],bytes=new byte[n]; in.readFully(iv); in.readFully(bytes);
        return new String(crypt(raw,iv,Cipher.DECRYPT_MODE,bytes),"UTF-8");
    }
    @JavascriptInterface public synchronized void cancel() {
        if(listener!=null) try { listener.close(); } catch(IOException ignored) {}
        listener=null;
    }
    @JavascriptInterface public synchronized String host(String offer) {
        cancel();
        try {
            InetAddress ip=lanAddress();
            ServerSocket server=new ServerSocket(0,4,ip); listener=server;
            server.setSoTimeout(1000);
            byte[] raw=new byte[22]; rng.nextBytes(raw);
            ByteBuffer.wrap(raw).put(ip.getAddress()).putShort((short)server.getLocalPort());
            String code="M"+Base64.encodeToString(raw,FLAGS);
            new Thread(()->{
                long until=android.os.SystemClock.elapsedRealtime()+300000;
                try {
                    while(!server.isClosed() && android.os.SystemClock.elapsedRealtime()<until) {
                        try(Socket socket=server.accept()) {
                            socket.setSoTimeout(2000);
                            String request=read(socket,raw);
                            if(request.equals("get")) write(socket,raw,"offer:"+offer);
                            else if(request.startsWith("answer:")) {
                                write(socket,raw,"ok");
                                String args=JSONObject.quote(code)+","+JSONObject.quote(request.substring(7));
                                web.post(()->web.evaluateJavascript("window.receiveLocalAnswer("+args+")",null));
                                break;
                            }
                        } catch(Exception ignored) {}
                    }
                } finally { try { server.close(); } catch(IOException ignored) {} }
            },"local-game-invite").start();
            return code;
        } catch(Exception e) { cancel(); return ""; }
    }
    @JavascriptInterface public void exchange(String code,String answer,int id) {
        new Thread(()->{
            String result="";
            try {
                byte[] raw=token(code);
                try(Socket socket=dial(raw)) {
                    write(socket,raw,answer.isEmpty()?"get":"answer:"+answer);
                    result=read(socket,raw);
                }
            } catch(Exception ignored) {}
            String args=id+","+JSONObject.quote(result);
            web.post(()->web.evaluateJavascript("window.localExchangeResult("+args+")",null));
        },"local-game-guest").start();
    }
}
