package local.lin.growth;
import org.json.*;
import java.time.*;
import java.util.*;
class Reports {
 static boolean inside(String s,String a,String b){return s.compareTo(a)>=0&&s.compareTo(b)<=0;}
 static boolean ok(JSONObject x){
  JSONObject m=x.optJSONObject("meta");
  return x.optString("deleted").isEmpty()&&!"diary".equals(x.optString("kind"))&&
   (m==null||!"仅本人".equals(m.optString("隐私")))&&!Arrays.asList("人物与团队","导师对话","领导与协作","智能简报","信息源","个人档案").contains(x.optString("group"));
 }
 static JSONObject compose(JSONArray rows,LocalDate end,int days)throws Exception{
  String a=end.minusDays(days-1).toString(),b=end.toString(),title=days==1?"个人日报":days==7?"RM 战队周报":"阶段总结";
  List<String> done=new ArrayList<>(),study=new ArrayList<>(),plan=new ArrayList<>(),more=new ArrayList<>();
  Map<String,String> names=new HashMap<>();int mins=0;JSONArray refs=new JSONArray();
  for(int i=0;i<rows.length();i++){JSONObject x=rows.getJSONObject(i);if(ok(x)&&x.optString("kind").equals("project"))names.put(x.optString("id"),x.optString("title"));}
  for(int i=0;i<rows.length();i++){
   JSONObject x=rows.getJSONObject(i);if(!ok(x))continue;
   String kind=x.optString("kind"),d=x.optString("date"),finish=x.optString("done"),due=x.optString("due"),p=names.get(x.optString("project"));
   String text=(p==null?"":"〔"+p+"〕")+x.optString("title");
   JSONObject m=x.optJSONObject("meta");
   if(kind.equals("task")&&inside(finish,a,b))done.add(finish+"  "+text);
   else if(kind.equals("study")&&inside(d,a,b)){study.add(d+"  "+text+"\n"+x.optString("body"));if(m!=null)mins+=Math.max(0,Math.min(1440,m.optInt("实际分钟")));}
   else if(kind.equals("task")&&(finish.isEmpty()||finish.compareTo(b)>0)&&!Arrays.asList("暂停","归档","放弃").contains(x.optString("status"))&&
   (inside(x.optString("focus"),a,b)||inside(due,a,b)||inside(d,a,b)))plan.add(text+(due.isEmpty()?"":" · 截止 "+due));
   else if((kind.equals("entry")||kind.equals("opportunity"))&&inside(d,a,b)&&m!=null&&"允许".equals(m.optString("报告")))more.add(text+"\n"+x.optString("body"));
   else continue;
   refs.put(x.optString("id"));
  }
  String body=a+(days==1?"":" 至 "+b)+"\n完成 "+done.size()+" 项 · 学习 "+mins+" 分钟\n\n一、已完成的任务\n"+list(done)+"\n\n二、学习记录原文\n"+list(study)+"\n\n三、待完成与计划\n"+list(plan)+(more.isEmpty()?"":"\n\n补充记录\n"+list(more));
  return new JSONObject().put("kind","report").put("group",title).put("date",a).put("due",b).put("title",title+" · "+b).put("body",body).put("refs",refs).put("id",UUID.randomUUID().toString()).put("status","进行中").put("period",(days==1?"day":days==7?"week":"range"+a)+b);
 }
 static String list(List<String> s){return s.isEmpty()?"本期暂无记录。":"• "+String.join("\n• ",s);}
 static int tick(JSONArray rows,LocalDate start,LocalDateTime now,String daily,String weekly)throws Exception{
  Set<String> seen=new HashSet<>();for(int i=0;i<rows.length();i++)seen.add(rows.getJSONObject(i).optString("period"));
  int n=0;for(LocalDate d=start;!d.isAfter(now.toLocalDate());d=d.plusDays(1)){
   for(int days:new int[]{1,7}){
    if(days==7&&d.getDayOfWeek()!=DayOfWeek.SUNDAY)continue;
    String time=days==1?daily:weekly;
    if(time.isEmpty()||now.isBefore(d.atTime(LocalTime.parse(time)))||!seen.add((days==1?"day":"week")+d))continue;
    rows.put(compose(rows,d,days));if(++n==31)return n;
   }
  }return n;
 }
}
