package local.lin.growth;
import java.time.*;import org.json.*;
class Check{
 public static void main(String[] args)throws Exception{
 JSONArray a=new JSONArray();
 a.put(new JSONObject("{kind:study,title:learn,date:'2026-12-31',meta:{实际分钟:'45'}}"));
 a.put(new JSONObject("{kind:study,title:secret,date:'2026-12-31',meta:{隐私:'仅本人'}}"));
 a.put(new JSONObject("{kind:task,title:done,done:'2027-01-02'}"));
 a.put(new JSONObject("{kind:task,title:plan,focus:'2027-01-03'}"));
 LocalDate d=LocalDate.parse("2026-12-31");
 assert Reports.tick(a,d,d.atTime(21,59),"22:00","21:00")==0;
 assert Reports.tick(a,d,d.atTime(22,0),"22:00","21:00")==1;
 assert Reports.tick(a,d,d.plusDays(3).atTime(21,0),"22:00","21:00")==3;
 String b=a.getJSONObject(7).getString("body");
 assert b.contains("45")&&b.contains("learn")&&b.contains("done")&&b.contains("plan")&&!b.contains("secret");
 assert Reports.tick(a,d,d.plusDays(3).atTime(22,0),"22:00","21:00")==1;
 assert Reports.tick(a,d,d.plusDays(3).atTime(22,0),"22:00","21:00")==0;
 System.out.println("PASS");
 }}
