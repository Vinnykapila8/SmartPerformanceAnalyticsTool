import java.util.*;
public class Student {
    private final int id; private String name, email, section;
    public Student(int id,String name,String email,String section){this.id=id;this.name=name;this.email=email;this.section=section;}
    public int getId(){return id;} public String getName(){return name;} public String getEmail(){return email;} public String getSection(){return section;}
    public void setName(String name){this.name=name;} public void setEmail(String email){this.email=email;} public void setSection(String section){this.section=section;}
    public String toJson(){return "{\"id\":"+id+",\"name\":"+q(name)+",\"email\":"+q(email)+",\"section\":"+q(section)+"}";}
    static String q(String s){
        String text=s==null?"":s;
        StringBuilder out=new StringBuilder("\"");
        for(int i=0;i<text.length();i++){
            char c=text.charAt(i);
            switch(c){
                case '\\': out.append("\\\\"); break;
                case '"': out.append("\\\""); break;
                case '\n': out.append("\\n"); break;
                case '\r': out.append("\\r"); break;
                case '\t': out.append("\\t"); break;
                default:
                    if(c<0x20||c==0x2028||c==0x2029) out.append(String.format("\\u%04x",(int)c)); else out.append(c);
            }
        }
        return out.append('"').toString();
    }
}
