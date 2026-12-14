public class Assessment {
    private final int id; private String title,subject; private double maxMarks;
    public Assessment(int id,String title,String subject,double maxMarks){this.id=id;this.title=title;this.subject=subject;this.maxMarks=maxMarks;}
    public int getId(){return id;} public String getTitle(){return title;} public String getSubject(){return subject;} public double getMaxMarks(){return maxMarks;}
    public String toJson(){return "{\"id\":"+id+",\"title\":"+Student.q(title)+",\"subject\":"+Student.q(subject)+",\"maxMarks\":"+maxMarks+"}";}
}
