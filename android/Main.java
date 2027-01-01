package local.lin.growth;
import android.app.*; import android.os.*; import android.content.*; import android.webkit.*; import android.widget.Toast;
import java.io.*; import java.nio.charset.StandardCharsets; import org.json.JSONObject;
public class Main extends Activity {
 WebView w;
 byte[] exportBytes;
 ValueCallback<android.net.Uri[]> picker;

 String read(InputStream input)throws IOException {
  try(InputStream in=input;ByteArrayOutputStream out=new ByteArrayOutputStream()){
   byte[] b=new byte[16384]; int n;
   while((n=in.read(b))!=-1){if(out.size()+n>8000000)throw new IOException();out.write(b,0,n);}
   return out.toString("UTF-8");
  }
 }
 void msg(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
 protected void onResume(){super.onResume();Daily.show(true);w.evaluateJavascript("window.syncReports&&syncReports()",null);}
 protected void onPause(){Daily.show(false);super.onPause();}
 SharedPreferences prefs(){return getSharedPreferences("local",0);}
 public class Bridge{
  @JavascriptInterface public String syncInfo(){
   return prefs().getString("syncStatus","尚未配对");
  }
  @JavascriptInterface public boolean paired(){return prefs().contains("pair");}
  @JavascriptInterface public void unpair(){
   prefs().edit().remove("pair").remove("syncStatus").apply();
  }
  @JavascriptInterface public void pairFile(){
   runOnUiThread(()->startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
      .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),5));
  }
  private volatile String pendingBefore,pendingAfter,pendingConfig,pendingStatus;
  @JavascriptInterface public boolean acceptSync(boolean ready){
   synchronized(Daily.class){
    if(pendingConfig==null||!pendingConfig.equals(prefs().getString("pair","")))return false;
    boolean apply=ready&&pendingBefore.equals(load())&&pendingAfter!=null;
    String state=pendingStatus;
    if(pendingAfter!=null&&!apply)state="编辑中，将稍后重试";
    if(apply&&!pendingBefore.equals(pendingAfter)){
     if(pendingAfter.getBytes(StandardCharsets.UTF_8).length>7800000){
      state="数据容量不足";apply=false;
     }else if(!prefs().edit().putString("preSync",pendingBefore).putString("rows",pendingAfter).commit()){
      state="保存失败，请检查手机空间";apply=false;
     }
    }
    prefs().edit().putString("syncStatus",state).apply();
    pendingAfter=null;pendingBefore=null;pendingConfig=null;
    return apply;
   }
  }
  @JavascriptInterface public void synchronize(){
   final String config=prefs().getString("pair","");
   final String before=load();
   new Thread(()->{
    String status;
    JSONObject result=null;
    try{
     result=LocalSync.exchange(config,before);
     int conflicts=result.getInt("conflicts");
     status="上次成功 "+java.time.LocalDateTime.now().toString().substring(0,16).replace('T',' ')+
            " · "+result.getJSONArray("rows").length()+" 条"+(conflicts>0?" · 冲突副本 "+conflicts:"");
    }catch(Exception e){
     String message=String.valueOf(e.getMessage());
     status=message.equals("HTTP 413")?"数据超出同步容量":message.equals("HTTP 422")?"记录格式不兼容，请检查电脑端":
      message.equals("HTTP 403")?"请重新配对":"连接失败，请核对电脑、Wi-Fi 和配对地址";
    }
    pendingBefore=before;
    pendingAfter=result==null?null:result.optJSONArray("rows").toString();
    pendingStatus=status;
    pendingConfig=config;
    runOnUiThread(()->{if(!isDestroyed())w.evaluateJavascript("window.synced&&synced()",null);});
   }).start();
  }

  @JavascriptInterface public void exportFile(String name,String encoded){
   runOnUiThread(()->{
    try{
     if(encoded.length()>710000)throw new IOException();
     exportBytes=android.util.Base64.decode(encoded,android.util.Base64.DEFAULT);
     Intent save=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
       .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE,new File(name).getName());
     startActivityForResult(save,4);
    }catch(Exception ex){msg("无法导出附件");}
   });
  }
  @JavascriptInterface public void request(String mode,String endpoint,String model,String key,String question){
   new Thread(()->{
    String result;
    try{result=Online.request(mode,endpoint,model,key,question);}
    catch(Exception e){result="请求失败，请检查网络、HTTPS 地址及返回格式";}
    String script="finishRequest("+JSONObject.quote(mode)+","+JSONObject.quote(result)+")";
    runOnUiThread(()->{if(!isDestroyed())w.evaluateJavascript(script,null);});
   }).start();
  }
  @JavascriptInterface public int tick(){return Daily.tick(Main.this,false);}
  @JavascriptInterface public String times(){return prefs().getString("day","22:00")+","+prefs().getString("week","21:00");}
  @JavascriptInterface public void timesSet(String d,String w){prefs().edit().putString("day",d).putString("week",w).apply();}
  @JavascriptInterface public String compose(String end,int days){try{return Reports.compose(new org.json.JSONArray(load()),java.time.LocalDate.parse(end),days).toString();}catch(Exception e){return "";}}
  @JavascriptInterface public void copy(String t){runOnUiThread(()->getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("报告",t)));}
  @JavascriptInterface public String prior(){return prefs().getString("backup","[]");}

  @JavascriptInterface public String load(){return getSharedPreferences("local",0).getString("rows","[]");}
  @JavascriptInterface public boolean save(String s){if(s.getBytes(StandardCharsets.UTF_8).length>7800000)return false;
   return getSharedPreferences("local",0).edit().putString("rows",s).commit();}
  @JavascriptInterface public void pick(boolean out){runOnUiThread(()->{
   Intent i=new Intent(out?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(out?"application/json":"*/*");
   if(out)i.putExtra(Intent.EXTRA_TITLE,"Growth-"+System.currentTimeMillis()+".json");
   try{startActivityForResult(i,out?2:1);}catch(Exception e){msg("请启用系统文件管理器");}
  });}
 }
 Bridge bridge=new Bridge();
 public void onCreate(Bundle b){
  super.onCreate(b);Daily.show(true);try{Daily.schedule(this);}catch(Exception ignored){msg("后台调度不可用，打开时将补报");}getWindow().setStatusBarColor(0xfff4f6fa);getWindow().getDecorView().setSystemUiVisibility(8192);
  w=new WebView(this);setContentView(w); WebSettings s=w.getSettings();
  s.setJavaScriptEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setBlockNetworkLoads(true);
  w.setWebViewClient(new WebViewClient(){public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}});
  w.setWebChromeClient(new WebChromeClient(){
   public boolean onShowFileChooser(WebView view, ValueCallback<android.net.Uri[]> callback, FileChooserParams params){
    picker=callback;
    try{
     startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),3);
    }catch(Exception ex){picker=null;callback.onReceiveValue(null);}
    return true;
   }
  });w.addJavascriptInterface(bridge,"Phone");
  try{w.loadDataWithBaseURL("https://growth.invalid/",read(getAssets().open("index.html")),"text/html","utf-8",null);}catch(Exception e){msg("读取应用失败");}
 }
 public void onBackPressed(){w.evaluateJavascript("window.back?back():false",v->{if(!"true".equals(v))moveTaskToBack(true);});}
 android.net.Uri[] FileChooserResult(int result,Intent data){
  if(result!=RESULT_OK||data==null||data.getData()==null)return null;
  return new android.net.Uri[]{data.getData()};
 }
 protected void onActivityResult(int code,int result,Intent data){
  super.onActivityResult(code,result,data);
  if(code==3&&picker!=null){
   picker.onReceiveValue(FileChooserResult(result,data));picker=null;return;
  }
  if(result!=RESULT_OK||data==null||data.getData()==null)return;
  try{
   if(code==5){
    String pairing=read(getContentResolver().openInputStream(data.getData()));
    String address=LocalSync.check(pairing);
    new AlertDialog.Builder(this).setTitle("配对 Ubuntu · "+address)
     .setMessage("仅选择自己电脑生成的文件。配对后会双向同步任务、日记、个人档案、报告、附件及回收站。")
     .setNegativeButton("取消",null).setPositiveButton("配对并同步",(dialog,button)->{
       prefs().edit().putString("pair",pairing).putString("syncStatus","已配对").apply();
       w.evaluateJavascript("startSync(true)",null);
     }).show();
    return;
   }
   if(code==4){
    try(OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){out.write(exportBytes);}
    exportBytes=null;msg("附件已保存");return;
   }
   if(code==1){String json=read(getContentResolver().openInputStream(data.getData()));
    w.evaluateJavascript("receive("+JSONObject.quote(json)+")",null);}
   if(code==2){try(OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){
    out.write(("{\"format\":\"growth-mobile-2\",\"records\":"+bridge.load()+"}").getBytes(StandardCharsets.UTF_8));}
    msg("备份已导出，请妥善保管");}
  }catch(Exception e){msg("文件操作失败，请核对权限和大小（上限 8 MB）");}
 }
}
