package local.lin.growth;
import java.io.*;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;
final class Online {
 static String request(String mode,String endpoint,String model,String key,String question) throws Exception {
  URL url=new URL(endpoint);
  if(!"https".equals(url.getProtocol())||url.getUserInfo()!=null||url.getHost().isEmpty())throw new IOException();
  HttpsURLConnection connection=(HttpsURLConnection)url.openConnection();
  try {
   connection.setConnectTimeout(12000);
   connection.setReadTimeout(60000);
   connection.setInstanceFollowRedirects(false);
   connection.setUseCaches(false);
   connection.setRequestProperty("User-Agent","GrowthAndroid/2.2");
   if(mode.equals("ai")){
    connection.setDoOutput(true);
    connection.setRequestMethod("POST");
    connection.setRequestProperty("Authorization","Bearer "+key);
    connection.setRequestProperty("Content-Type","application/json");
    JSONObject message=new JSONObject().put("role","user").put("content",question);
    JSONObject body=new JSONObject().put("model",model).put("messages",new JSONArray().put(message));
    try(OutputStream stream=connection.getOutputStream()){stream.write(body.toString().getBytes("UTF-8"));}
   }
   int code=connection.getResponseCode();
   if(code!=200)return "HTTP "+code;
   try(InputStream stream=connection.getInputStream();ByteArrayOutputStream buffer=new ByteArrayOutputStream()){
    byte[] bytes=new byte[8192];
    int n;
    while((n=stream.read(bytes))!=-1){
     if(buffer.size()+n>1500000)return "响应超过 1.5 MB";
     buffer.write(bytes,0,n);
    }
    String result=buffer.toString("UTF-8");
    if(mode.equals("ai"))return new JSONObject(result).getJSONArray("choices").getJSONObject(0).getJSONObject("message").getString("content");
    return result;
   }
  }finally{connection.disconnect();}
 }
}
