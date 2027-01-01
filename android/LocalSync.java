package local.lin.growth;

import android.util.Base64;
import java.io.*;
import java.net.*;
import java.security.KeyStore;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import javax.net.ssl.*;
import org.json.*;

final class LocalSync {
    static String check(String config) throws Exception {
        JSONObject p = new JSONObject(config);
        String ip = p.getString("ip");
        if (!"growth-pair-1".equals(p.getString("format")) ||
            !InetAddress.getByName(ip).isSiteLocalAddress() ||
            !ip.matches("[0-9.]+") || p.getInt("port") != 38451 ||
            !p.getString("token").matches("[A-Za-z0-9_-]{43}"))
            throw new IOException();
        return ip;
    }

    static JSONObject exchange(String config, String data) throws Exception {
        JSONObject p = new JSONObject(config);
        String ip = check(config);
        byte[] encoded = Base64.decode(p.getString("cert"),Base64.DEFAULT);
        X509Certificate cert = (X509Certificate) CertificateFactory.getInstance("X.509")
            .generateCertificate(new ByteArrayInputStream(encoded));
        cert.checkValidity();
        KeyStore store = KeyStore.getInstance(KeyStore.getDefaultType());
        store.load(null,null);
        store.setCertificateEntry("ubuntu",cert);
        TrustManagerFactory factory=TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        factory.init(store);
        SSLContext context=SSLContext.getInstance("TLS");
        context.init(null,factory.getTrustManagers(),null);
        URL url=new URL("https://"+ip+":38451/sync");
        HttpsURLConnection connection=(HttpsURLConnection)url.openConnection(Proxy.NO_PROXY);
        try {
            connection.setSSLSocketFactory(context.getSocketFactory());
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(4500);
            connection.setReadTimeout(18000);
            connection.setDoOutput(true);
            connection.setRequestMethod("POST");
            connection.setRequestProperty("Authorization","Bearer "+p.getString("token"));
            connection.setRequestProperty("Content-Type","application/json");
            byte[] bytes=data.getBytes("UTF-8");
            connection.setFixedLengthStreamingMode(bytes.length);
            try(OutputStream out=connection.getOutputStream()){out.write(bytes);}
            int code=connection.getResponseCode();
            if(code!=200)throw new IOException("HTTP "+code);
            try(InputStream in=connection.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] buffer=new byte[16384];
                int n;
                while((n=in.read(buffer))!=-1){
                    if(out.size()+n>8000000)throw new IOException("HTTP 413");
                    out.write(buffer,0,n);
                }
                return new JSONObject(out.toString("UTF-8"));
            }
        }finally{connection.disconnect();}
    }
}
