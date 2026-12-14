import java.util.*;
public class AnalyticsService {
    public static double total(List<Result> results){double sum=0;for(Result r:results)sum+=r.getMarks();return sum;}
    public static double average(List<Result> results){return results.isEmpty()?0:total(results)/results.size();}
    public static double percentage(double obtained,double maximum){return maximum<=0?0:obtained*100.0/maximum;}
    public static String grade(double percent){if(percent>=90)return "A+";if(percent>=80)return "A";if(percent>=70)return "B";if(percent>=60)return "C";if(percent>=50)return "D";return "F";}
    public static int linearSearch(List<Student> students,String name){for(int i=0;i<students.size();i++)if(students.get(i).getName().equalsIgnoreCase(name))return i;return -1;}
    public static List<Student> sortedByName(List<Student> students){List<Student> copy=new ArrayList<>(students);copy.sort(Comparator.comparing(Student::getName,String.CASE_INSENSITIVE_ORDER));return copy;}
    public static List<Student> sortedById(List<Student> students){List<Student> copy=new ArrayList<>(students);copy.sort(Comparator.comparingInt(Student::getId));return copy;}
}
