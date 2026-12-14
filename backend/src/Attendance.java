public class Attendance {
    private final int studentId;
    private final String studentName;
    private final String subject;
    private final String date;
    private final String status;

    public Attendance(int studentId, String studentName, String subject, String date, String status) {
        this.studentId = studentId;
        this.studentName = studentName;
        this.subject = subject;
        this.date = date;
        this.status = status;
    }

    public String toJson() {
        return "{\"studentId\":" + studentId
                + ",\"studentName\":" + Student.q(studentName)
                + ",\"subject\":" + Student.q(subject)
                + ",\"date\":" + Student.q(date)
                + ",\"status\":" + Student.q(status) + "}";
    }
}
