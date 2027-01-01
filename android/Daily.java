package local.lin.growth;
import android.app.job.*;import android.content.*;import java.time.*;import org.json.*;
public class Daily extends JobService {
 static boolean visible;
 static synchronized void show(boolean on){visible=on;}
 static void schedule(Context c){
  JobScheduler s=c.getSystemService(JobScheduler.class);
  if(s.getPendingJob(203)==null)s.schedule(new JobInfo.Builder(203,new ComponentName(c,Daily.class)).setPeriodic(900000).setPersisted(true).build());
 }
 static synchronized int tick(Context c,boolean bg){
  if(bg&&visible)return 0;
  SharedPreferences p=c.getSharedPreferences("local",0);
  try{
   LocalDateTime now=LocalDateTime.now();String old=p.getString("rows","[]");
   JSONArray a=new JSONArray(old);if(a.length()==0)return 0;
   LocalDate from=LocalDate.parse(p.getString("from",now.toLocalDate().toString()));
   int n=Reports.tick(a,from,now,p.getString("day","22:00"),p.getString("week","21:00"));
   SharedPreferences.Editor ed=p.edit();
   if(n>0){String v=a.toString();if(v.getBytes("UTF-8").length>7800000)return -1;ed.putString("rows",v);}
   if(n<31)ed.putString("from",now.toLocalDate().toString());
   if(!now.toLocalDate().toString().equals(p.getString("last","")))ed.putString("last",now.toLocalDate().toString()).putString("backup",old);
   return ed.commit()?n:-1;
  }catch(Exception e){return -1;}
 }
 public boolean onStartJob(JobParameters p){new Thread(()->jobFinished(p,tick(this,true)<0)).start();return true;}
 public boolean onStopJob(JobParameters p){return true;}
}
