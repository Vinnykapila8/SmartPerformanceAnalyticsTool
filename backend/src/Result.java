public class Result {
    private final int studentId,assessmentId; private double marks;
    public Result(int studentId,int assessmentId,double marks){this.studentId=studentId;this.assessmentId=assessmentId;this.marks=marks;}
    public int getStudentId(){return studentId;} public int getAssessmentId(){return assessmentId;} public double getMarks(){return marks;}
    public void setMarks(double marks){this.marks=marks;}
}
