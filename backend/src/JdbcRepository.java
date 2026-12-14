import java.sql.*;
import java.time.LocalDate;
import java.util.*;

public class JdbcRepository {
    private final String url;
    private final String user;
    private final String password;

    public JdbcRepository() {
        url = environment("SP_DB_URL", "jdbc:mysql://localhost:3306/smart_performance");
        user = environment("SP_DB_USER", "root");
        password = environment("SP_DB_PASSWORD", "");
    }

    public void verifyConnection() throws SQLException {
        try (Connection ignored = openConnection()) {
        }
    }

    public List<Student> listStudents() throws SQLException {
        List<Student> students = new ArrayList<>();
        String sql = "SELECT id, name, email, section FROM students ORDER BY id";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(sql);
             ResultSet rows = statement.executeQuery()) {
            while (rows.next()) {
                students.add(new Student(
                        rows.getInt("id"),
                        rows.getString("name"),
                        rows.getString("email"),
                        rows.getString("section")));
            }
        }
        return students;
    }

    public Student addStudent(String name, String email, String section) throws SQLException {
        String sql = "INSERT INTO students (name, email, section) VALUES (?, ?, ?)";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            statement.setString(1, name);
            statement.setString(2, email);
            statement.setString(3, section);
            statement.executeUpdate();
            try (ResultSet keys = statement.getGeneratedKeys()) {
                if (!keys.next()) {
                    throw new SQLException("Database did not return the new student ID");
                }
                return new Student(keys.getInt(1), name, email, section);
            }
        }
    }

    public boolean updateStudent(int id, String name, String email, String section) throws SQLException {
        try (Connection connection = openConnection()) {
            connection.setAutoCommit(false);
            try {
                try (PreparedStatement statement = connection.prepareStatement(
                        "SELECT id FROM students WHERE id = ? FOR UPDATE")) {
                    statement.setInt(1, id);
                    try (ResultSet row = statement.executeQuery()) {
                        if (!row.next()) {
                            connection.rollback();
                            return false;
                        }
                    }
                }

                try (PreparedStatement statement = connection.prepareStatement(
                        "UPDATE students SET name = ?, email = ?, section = ? WHERE id = ?")) {
                    statement.setString(1, name);
                    statement.setString(2, email);
                    statement.setString(3, section);
                    statement.setInt(4, id);
                    statement.executeUpdate();
                }
                connection.commit();
                return true;
            } catch (SQLException | RuntimeException exception) {
                connection.rollback();
                throw exception;
            } finally {
                connection.setAutoCommit(true);
            }
        }
    }

    public boolean deleteStudent(int id) throws SQLException {
        String sql = "DELETE FROM students WHERE id = ?";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setInt(1, id);
            return statement.executeUpdate() > 0;
        }
    }

    public List<Assessment> listAssessments() throws SQLException {
        List<Assessment> assessments = new ArrayList<>();
        String sql = "SELECT id, title, subject, max_marks FROM assessments ORDER BY id";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(sql);
             ResultSet rows = statement.executeQuery()) {
            while (rows.next()) {
                assessments.add(new Assessment(
                        rows.getInt("id"),
                        rows.getString("title"),
                        rows.getString("subject"),
                        rows.getDouble("max_marks")));
            }
        }
        return assessments;
    }

    public Assessment addAssessment(String title, String subject, double maxMarks) throws SQLException {
        if (!Double.isFinite(maxMarks) || maxMarks <= 0) {
            throw new IllegalArgumentException("Maximum marks must be greater than zero");
        }
        String sql = "INSERT INTO assessments (title, subject, max_marks) VALUES (?, ?, ?)";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            statement.setString(1, title);
            statement.setString(2, subject);
            statement.setDouble(3, maxMarks);
            statement.executeUpdate();
            try (ResultSet keys = statement.getGeneratedKeys()) {
                if (!keys.next()) {
                    throw new SQLException("Database did not return the new assessment ID");
                }
                return new Assessment(keys.getInt(1), title, subject, maxMarks);
            }
        }
    }

    public boolean updateAssessment(int id, String title, String subject, double maxMarks) throws SQLException {
        if (!Double.isFinite(maxMarks) || maxMarks <= 0) {
            throw new IllegalArgumentException("Maximum marks must be greater than zero");
        }
        try (Connection connection = openConnection()) {
            connection.setAutoCommit(false);
            try {
                String assessmentSql = "SELECT id FROM assessments WHERE id = ? FOR UPDATE";
                try (PreparedStatement statement = connection.prepareStatement(assessmentSql)) {
                    statement.setInt(1, id);
                    try (ResultSet row = statement.executeQuery()) {
                        if (!row.next()) {
                            connection.rollback();
                            return false;
                        }
                    }
                }

                String marksSql = "SELECT MAX(marks) AS highest_mark FROM results WHERE assessment_id = ?";
                try (PreparedStatement statement = connection.prepareStatement(marksSql)) {
                    statement.setInt(1, id);
                    try (ResultSet row = statement.executeQuery()) {
                        if (row.next() && row.getObject("highest_mark") != null
                                && row.getDouble("highest_mark") > maxMarks) {
                            throw new IllegalArgumentException(
                                    "Maximum marks cannot be lower than an already recorded mark");
                        }
                    }
                }

                String updateSql = "UPDATE assessments SET title = ?, subject = ?, max_marks = ? WHERE id = ?";
                try (PreparedStatement statement = connection.prepareStatement(updateSql)) {
                    statement.setString(1, title);
                    statement.setString(2, subject);
                    statement.setDouble(3, maxMarks);
                    statement.setInt(4, id);
                    statement.executeUpdate();
                }
                connection.commit();
                return true;
            } catch (SQLException | RuntimeException exception) {
                connection.rollback();
                throw exception;
            } finally {
                connection.setAutoCommit(true);
            }
        }
    }

    public boolean deleteAssessment(int id) throws SQLException {
        String sql = "DELETE FROM assessments WHERE id = ?";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setInt(1, id);
            return statement.executeUpdate() > 0;
        }
    }

    public void saveResult(int studentId, int assessmentId, double marks) throws SQLException {
        if (!Double.isFinite(marks) || marks < 0) {
            throw new IllegalArgumentException("Marks must be a non-negative number");
        }

        String studentSql = "SELECT 1 FROM students WHERE id = ?";
        String assessmentSql = "SELECT max_marks FROM assessments WHERE id = ? FOR UPDATE";
        String resultSql = "INSERT INTO results (student_id, assessment_id, marks) VALUES (?, ?, ?) "
                + "ON DUPLICATE KEY UPDATE marks = VALUES(marks)";
        try (Connection connection = openConnection()) {
            connection.setAutoCommit(false);
            try {
                try (PreparedStatement statement = connection.prepareStatement(studentSql)) {
                    statement.setInt(1, studentId);
                    try (ResultSet row = statement.executeQuery()) {
                        if (!row.next()) {
                            throw new IllegalArgumentException("Student not found");
                        }
                    }
                }

                double maxMarks;
                try (PreparedStatement statement = connection.prepareStatement(assessmentSql)) {
                    statement.setInt(1, assessmentId);
                    try (ResultSet row = statement.executeQuery()) {
                        if (!row.next()) {
                            throw new IllegalArgumentException("Assessment not found");
                        }
                        maxMarks = row.getDouble("max_marks");
                    }
                }
                if (marks > maxMarks) {
                    throw new IllegalArgumentException("Marks cannot exceed the assessment maximum");
                }

                try (PreparedStatement statement = connection.prepareStatement(resultSql)) {
                    statement.setInt(1, studentId);
                    statement.setInt(2, assessmentId);
                    statement.setDouble(3, marks);
                    statement.executeUpdate();
                }
                connection.commit();
            } catch (SQLException | RuntimeException exception) {
                connection.rollback();
                throw exception;
            } finally {
                connection.setAutoCommit(true);
            }
        }
    }

    public List<Result> listResults() throws SQLException {
        List<Result> results = new ArrayList<>();
        String sql = "SELECT student_id, assessment_id, marks FROM results "
                + "ORDER BY student_id, assessment_id";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(sql);
             ResultSet rows = statement.executeQuery()) {
            while (rows.next()) {
                results.add(new Result(
                        rows.getInt("student_id"),
                        rows.getInt("assessment_id"),
                        rows.getDouble("marks")));
            }
        }
        return results;
    }

    public boolean deleteResult(int studentId, int assessmentId) throws SQLException {
        String sql = "DELETE FROM results WHERE student_id = ? AND assessment_id = ?";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setInt(1, studentId);
            statement.setInt(2, assessmentId);
            return statement.executeUpdate() > 0;
        }
    }

    public List<Attendance> listAttendance() throws SQLException {
        List<Attendance> records = new ArrayList<>();
        String sql = "SELECT a.student_id, s.name, a.subject, a.attendance_date, a.status "
                + "FROM attendance a JOIN students s ON s.id = a.student_id "
                + "ORDER BY a.attendance_date DESC, a.subject, s.name";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(sql);
             ResultSet rows = statement.executeQuery()) {
            while (rows.next()) {
                records.add(new Attendance(
                        rows.getInt("student_id"),
                        rows.getString("name"),
                        rows.getString("subject"),
                        rows.getDate("attendance_date").toString(),
                        rows.getString("status")));
            }
        }
        return records;
    }

    public Attendance saveAttendance(int studentId, String subject, LocalDate date, String status)
            throws SQLException {
        if (subject == null || subject.trim().isEmpty()) {
            throw new IllegalArgumentException("Subject is required");
        }
        if (!"Present".equals(status) && !"Absent".equals(status) && !"Late".equals(status)) {
            throw new IllegalArgumentException("Status must be Present, Absent, or Late");
        }

        String studentSql = "SELECT name FROM students WHERE id = ?";
        String saveSql = "INSERT INTO attendance (student_id, subject, attendance_date, status) "
                + "VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE status = VALUES(status)";
        try (Connection connection = openConnection()) {
            String studentName;
            try (PreparedStatement statement = connection.prepareStatement(studentSql)) {
                statement.setInt(1, studentId);
                try (ResultSet row = statement.executeQuery()) {
                    if (!row.next()) {
                        throw new IllegalArgumentException("Student not found");
                    }
                    studentName = row.getString("name");
                }
            }

            try (PreparedStatement statement = connection.prepareStatement(saveSql)) {
                statement.setInt(1, studentId);
                statement.setString(2, subject.trim());
                statement.setDate(3, java.sql.Date.valueOf(date));
                statement.setString(4, status);
                statement.executeUpdate();
            }
            return new Attendance(studentId, studentName, subject.trim(), date.toString(), status);
        }
    }

    public boolean deleteAttendance(int studentId, String subject, LocalDate date) throws SQLException {
        if (subject == null || subject.trim().isEmpty()) {
            throw new IllegalArgumentException("Subject is required");
        }
        String sql = "DELETE FROM attendance "
                + "WHERE student_id = ? AND subject = ? AND attendance_date = ?";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setInt(1, studentId);
            statement.setString(2, subject.trim());
            statement.setDate(3, java.sql.Date.valueOf(date));
            return statement.executeUpdate() > 0;
        }
    }

    public String analyticsJson() throws SQLException {
        int resultCount;
        double overallAverage;
        String overallSql = "SELECT COUNT(*) AS result_count, "
                + "COALESCE(AVG(r.marks * 100.0 / a.max_marks), 0) AS average_percentage "
                + "FROM results r JOIN assessments a ON a.id = r.assessment_id";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(overallSql);
             ResultSet row = statement.executeQuery()) {
            row.next();
            resultCount = row.getInt("result_count");
            overallAverage = row.getDouble("average_percentage");
        }

        Map<String, Integer> gradeCounts = new LinkedHashMap<>();
        for (String letter : new String[]{"A+", "A", "B", "C", "D", "F"}) {
            gradeCounts.put(letter, 0);
        }
        List<String> rankingItems = new ArrayList<>();
        String rankingSql = "SELECT s.id, s.name, s.email, s.section, "
                + "COUNT(r.marks) AS result_count, "
                + "COALESCE(AVG(r.marks * 100.0 / a.max_marks), 0) AS average_percentage "
                + "FROM students s "
                + "LEFT JOIN results r ON r.student_id = s.id "
                + "LEFT JOIN assessments a ON a.id = r.assessment_id "
                + "GROUP BY s.id, s.name, s.email, s.section "
                + "ORDER BY average_percentage DESC, s.id";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(rankingSql);
             ResultSet rows = statement.executeQuery()) {
            double previousAverage = Double.NaN;
            int position = 0;
            int seen = 0;
            while (rows.next()) {
                seen++;
                double average = rows.getDouble("average_percentage");
                if (Double.compare(average, previousAverage) != 0) {
                    position = seen;
                }
                previousAverage = average;
                Student student = new Student(
                        rows.getInt("id"),
                        rows.getString("name"),
                        rows.getString("email"),
                        rows.getString("section"));
                int studentResults = rows.getInt("result_count");
                if (studentResults > 0) {
                    String letter = AnalyticsService.grade(average);
                    gradeCounts.merge(letter, 1, Integer::sum);
                }
                rankingItems.add("{\"rank\":" + position
                        + ",\"student\":" + student.toJson()
                        + ",\"average\":" + average
                        + ",\"resultCount\":" + studentResults
                        + ",\"grade\":" + Student.q(AnalyticsService.grade(average)) + "}");
            }
        }

        List<String> subjectItems = new ArrayList<>();
        String subjectSql = "SELECT a.subject, COUNT(*) AS result_count, "
                + "COALESCE(AVG(r.marks * 100.0 / a.max_marks), 0) AS average_percentage "
                + "FROM results r JOIN assessments a ON a.id = r.assessment_id "
                + "GROUP BY a.subject ORDER BY a.subject";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(subjectSql);
             ResultSet rows = statement.executeQuery()) {
            while (rows.next()) {
                subjectItems.add("{\"subject\":" + Student.q(rows.getString("subject"))
                        + ",\"resultCount\":" + rows.getInt("result_count")
                        + ",\"average\":" + rows.getDouble("average_percentage") + "}");
            }
        }

        int attendanceCount;
        int attendedCount;
        String attendanceSql = "SELECT COUNT(*) AS record_count, "
                + "COALESCE(SUM(CASE WHEN status IN ('Present', 'Late') THEN 1 ELSE 0 END), 0) "
                + "AS attended_count FROM attendance";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(attendanceSql);
             ResultSet row = statement.executeQuery()) {
            row.next();
            attendanceCount = row.getInt("record_count");
            attendedCount = row.getInt("attended_count");
        }

        List<String> attendanceSubjectItems = new ArrayList<>();
        String attendanceSubjectSql = "SELECT subject, COUNT(*) AS record_count, "
                + "SUM(CASE WHEN status IN ('Present', 'Late') THEN 1 ELSE 0 END) AS attended_count "
                + "FROM attendance GROUP BY subject ORDER BY subject";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(attendanceSubjectSql);
             ResultSet rows = statement.executeQuery()) {
            while (rows.next()) {
                int subjectRecords = rows.getInt("record_count");
                int subjectAttended = rows.getInt("attended_count");
                double percentage = subjectRecords == 0 ? 0 : subjectAttended * 100.0 / subjectRecords;
                attendanceSubjectItems.add("{\"subject\":" + Student.q(rows.getString("subject"))
                        + ",\"recordCount\":" + subjectRecords
                        + ",\"attendedCount\":" + subjectAttended
                        + ",\"percentage\":" + percentage + "}");
            }
        }
        double attendancePercentage = attendanceCount == 0
                ? 0
                : attendedCount * 100.0 / attendanceCount;

        List<String> gradeItems = new ArrayList<>();
        for (Map.Entry<String, Integer> entry : gradeCounts.entrySet()) {
            gradeItems.add("{\"grade\":" + Student.q(entry.getKey()) + ",\"count\":" + entry.getValue() + "}");
        }

        String assessmentTrend = jsonList(
                "SELECT a.id, a.title, a.subject, a.max_marks, COUNT(r.marks) AS result_count, "
                        + "AVG(r.marks * 100.0 / a.max_marks) AS average_percentage "
                        + "FROM assessments a JOIN results r ON r.assessment_id = a.id "
                        + "GROUP BY a.id, a.title, a.subject, a.max_marks ORDER BY a.id",
                rows -> "{\"assessmentId\":" + rows.getInt("id")
                        + ",\"title\":" + Student.q(rows.getString("title"))
                        + ",\"subject\":" + Student.q(rows.getString("subject"))
                        + ",\"resultCount\":" + rows.getInt("result_count")
                        + ",\"average\":" + rows.getDouble("average_percentage") + "}");

        String attendanceTrend = jsonList(
                "SELECT d, record_count, attended_count FROM ("
                        + "SELECT attendance_date AS d, COUNT(*) AS record_count, "
                        + "SUM(CASE WHEN status IN ('Present', 'Late') THEN 1 ELSE 0 END) AS attended_count "
                        + "FROM attendance GROUP BY attendance_date ORDER BY attendance_date DESC LIMIT 30"
                        + ") recent ORDER BY d",
                rows -> {
                    int total = rows.getInt("record_count");
                    int attended = rows.getInt("attended_count");
                    return "{\"date\":" + Student.q(rows.getDate("d").toString())
                            + ",\"recordCount\":" + total
                            + ",\"attendedCount\":" + attended
                            + ",\"percentage\":" + (total == 0 ? 0 : attended * 100.0 / total) + "}";
                });

        String attendanceStatus = jsonList(
                "SELECT status, COUNT(*) AS c FROM attendance GROUP BY status",
                rows -> "{\"status\":" + Student.q(rows.getString("status"))
                        + ",\"count\":" + rows.getInt("c") + "}");

        return "{\"resultCount\":" + resultCount
                + ",\"averageMarks\":" + overallAverage
                + ",\"rankings\":[" + String.join(",", rankingItems) + "]"
                + ",\"subjects\":[" + String.join(",", subjectItems) + "]"
                + ",\"attendance\":{\"recordCount\":" + attendanceCount
                + ",\"attendedCount\":" + attendedCount
                + ",\"percentage\":" + attendancePercentage + "}"
                + ",\"attendanceBySubject\":[" + String.join(",", attendanceSubjectItems) + "]"
                + ",\"gradeDistribution\":[" + String.join(",", gradeItems) + "]"
                + ",\"assessmentTrend\":" + assessmentTrend
                + ",\"attendanceTrend\":" + attendanceTrend
                + ",\"attendanceStatus\":" + attendanceStatus + "}";
    }

    /** Adds the timestamp columns used for activity and trends to databases created by older versions. */
    public void migrate() throws SQLException {
        addColumnIfMissing("students", "created_at", "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP");
        addColumnIfMissing("results", "recorded_at",
                "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP");
        addColumnIfMissing("attendance", "marked_at",
                "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP");
    }

    // Table, column and definition below are fixed constants from migrate(), never user input.
    private void addColumnIfMissing(String table, String column, String definition) throws SQLException {
        String check = "SELECT COUNT(*) FROM information_schema.COLUMNS "
                + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(check)) {
            statement.setString(1, table);
            statement.setString(2, column);
            try (ResultSet row = statement.executeQuery()) {
                row.next();
                if (row.getInt(1) > 0) {
                    return;
                }
            }
            try (Statement alter = connection.createStatement()) {
                alter.execute("ALTER TABLE " + table + " ADD COLUMN " + column + " " + definition);
                System.out.println("Database upgraded: added " + table + "." + column);
            }
        }
    }

    private interface RowMapper {
        String map(ResultSet rows) throws SQLException;
    }

    private String jsonList(String sql, RowMapper mapper) throws SQLException {
        StringJoiner json = new StringJoiner(",", "[", "]");
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(sql);
             ResultSet rows = statement.executeQuery()) {
            while (rows.next()) {
                json.add(mapper.map(rows));
            }
        }
        return json.toString();
    }

    /** Latest changes across students, marks and attendance, newest first. */
    public String activityJson(int limit) throws SQLException {
        String sql = "SELECT * FROM ("
                + "(SELECT 'student' AS kind, s.name AS title, CONCAT('Added to section ', s.section) AS detail, "
                + "s.created_at AS happened_at FROM students s ORDER BY s.created_at DESC, s.id DESC LIMIT ?) "
                + "UNION ALL "
                + "(SELECT 'marks', st.name, CONCAT(a.title, ': ', r.marks, ' / ', a.max_marks), r.recorded_at "
                + "FROM results r JOIN students st ON st.id = r.student_id "
                + "JOIN assessments a ON a.id = r.assessment_id ORDER BY r.recorded_at DESC LIMIT ?) "
                + "UNION ALL "
                + "(SELECT 'attendance', st.name, CONCAT(at.status, ' in ', at.subject, ' on ', at.attendance_date), at.marked_at "
                + "FROM attendance at JOIN students st ON st.id = at.student_id ORDER BY at.marked_at DESC LIMIT ?)"
                + ") feed ORDER BY happened_at DESC LIMIT ?";
        StringJoiner json = new StringJoiner(",", "[", "]");
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setInt(1, limit);
            statement.setInt(2, limit);
            statement.setInt(3, limit);
            statement.setInt(4, limit);
            try (ResultSet rows = statement.executeQuery()) {
                while (rows.next()) {
                    json.add("{\"kind\":" + Student.q(rows.getString("kind"))
                            + ",\"title\":" + Student.q(rows.getString("title"))
                            + ",\"detail\":" + Student.q(rows.getString("detail"))
                            + ",\"at\":" + Student.q(rows.getTimestamp("happened_at").toLocalDateTime().toString()) + "}");
                }
            }
        }
        return json.toString();
    }

    // ---- optional user accounts (the app never requires one) ----

    public void ensureUsersTable() throws SQLException {
        String sql = "CREATE TABLE IF NOT EXISTS users ("
                + "id INT NOT NULL AUTO_INCREMENT, "
                + "username VARCHAR(80) NOT NULL, "
                + "display_name VARCHAR(150) NOT NULL, "
                + "password_salt VARCHAR(64) NOT NULL, "
                + "password_hash VARCHAR(128) NOT NULL, "
                + "created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, "
                + "PRIMARY KEY (id), UNIQUE KEY uq_users_username (username)"
                + ") ENGINE=InnoDB";
        try (Connection connection = openConnection();
             Statement statement = connection.createStatement()) {
            statement.execute(sql);
        }
    }

    public void createUser(AuthService.UserAccount account) throws SQLException {
        String sql = "INSERT INTO users (username, display_name, password_salt, password_hash) VALUES (?, ?, ?, ?)";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, account.username);
            statement.setString(2, account.displayName);
            statement.setString(3, account.salt);
            statement.setString(4, account.hash);
            statement.executeUpdate();
        }
    }

    public AuthService.UserAccount findUser(String username) throws SQLException {
        String sql = "SELECT username, display_name, password_salt, password_hash FROM users WHERE username = ?";
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, username);
            try (ResultSet row = statement.executeQuery()) {
                if (!row.next()) {
                    return null;
                }
                return new AuthService.UserAccount(row.getString("username"), row.getString("display_name"),
                        row.getString("password_salt"), row.getString("password_hash"));
            }
        }
    }

    private Connection openConnection() throws SQLException {
        return DriverManager.getConnection(url, user, password);
    }

    private static String environment(String name, String defaultValue) {
        String value = System.getenv(name);
        return value == null || value.trim().isEmpty() ? defaultValue : value;
    }
}
