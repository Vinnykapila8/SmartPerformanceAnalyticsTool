import com.sun.net.httpserver.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.concurrent.Executors;

public class SmartPerformanceServer {
    private static final JdbcRepository repository = new JdbcRepository();
    private static final AuthService auth = new AuthService(repository);
    private static final Map<String, String> TYPES = Map.ofEntries(
            Map.entry(".html", "text/html; charset=utf-8"),
            Map.entry(".css", "text/css; charset=utf-8"),
            Map.entry(".js", "application/javascript; charset=utf-8"),
            Map.entry(".json", "application/json; charset=utf-8"),
            Map.entry(".svg", "image/svg+xml"),
            Map.entry(".png", "image/png"),
            Map.entry(".jpg", "image/jpeg"),
            Map.entry(".ico", "image/x-icon"),
            Map.entry(".woff2", "font/woff2"));

    public static void main(String[] args) throws Exception {
        try {
            repository.verifyConnection();
            repository.migrate();
        } catch (SQLException exception) {
            System.err.println();
            System.err.println("Could not connect to MySQL: " + exception.getMessage());
            System.err.println("Check that MySQL is running, schema.sql has been imported, and that");
            System.err.println("SP_DB_URL, SP_DB_USER and SP_DB_PASSWORD are correct (see README.md).");
            System.exit(1);
        }
        auth.initialise();

        String host = System.getenv("SP_HOST");
        int port = Integer.parseInt(System.getenv("SP_PORT") == null ? "8787" : System.getenv("SP_PORT"));
        InetAddress address = host == null || host.trim().isEmpty()
                ? InetAddress.getLoopbackAddress()
                : InetAddress.getByName(host.trim());
        HttpServer server = HttpServer.create(new InetSocketAddress(address, port), 0);
        server.createContext("/api/", SmartPerformanceServer::api);
        server.createContext("/", SmartPerformanceServer::staticFiles);
        server.setExecutor(Executors.newFixedThreadPool(8));
        server.start();
        System.out.println("Smart Performance Analytics running at http://localhost:" + port);
    }

    private static void api(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        String method = exchange.getRequestMethod();
        try {
            if (path.equals("/api/health") && method.equals("GET")) {
                repository.verifyConnection();
                send(exchange, 200, "{\"ok\":true}");
                return;
            }

            if (path.equals("/api/activity") && method.equals("GET")) {
                send(exchange, 200, repository.activityJson(8));
                return;
            }

            if (path.startsWith("/api/auth/")) {
                authRoutes(exchange, path, method);
                return;
            }

            if (path.equals("/api/students")) {
                if (method.equals("GET")) {
                    send(exchange, 200, studentsJson(repository.listStudents()));
                    return;
                }
                if (method.equals("POST")) {
                    Map<String, String> values = params(exchange);
                    Student student = repository.addStudent(
                            limited(values, "name", 150),
                            email(values),
                            limited(values, "section", 80));
                    send(exchange, 201, student.toJson());
                    return;
                }
            }

            if (path.startsWith("/api/students/") && method.equals("PUT")) {
                int id = Integer.parseInt(path.substring(path.lastIndexOf('/') + 1));
                Map<String, String> values = params(exchange);
                boolean updated = repository.updateStudent(
                        id,
                        limited(values, "name", 150),
                        email(values),
                        limited(values, "section", 80));
                if (!updated) {
                    send(exchange, 404, "{\"error\":\"Student not found\"}");
                    return;
                }
                send(exchange, 200, "{\"ok\":true}");
                return;
            }

            if (path.startsWith("/api/students/") && method.equals("DELETE")) {
                int id = Integer.parseInt(path.substring(path.lastIndexOf('/') + 1));
                boolean deleted = repository.deleteStudent(id);
                if (!deleted) {
                    send(exchange, 404, "{\"error\":\"Student not found\"}");
                    return;
                }
                send(exchange, 200, "{\"ok\":true}");
                return;
            }

            if (path.equals("/api/assessments")) {
                if (method.equals("GET")) {
                    send(exchange, 200, assessmentsJson(repository.listAssessments()));
                    return;
                }
                if (method.equals("POST")) {
                    Map<String, String> values = params(exchange);
                    Assessment assessment = repository.addAssessment(
                            limited(values, "title", 150),
                            limited(values, "subject", 100),
                            number(values, "maxMarks"));
                    send(exchange, 201, assessment.toJson());
                    return;
                }
            }

            if (path.startsWith("/api/assessments/")) {
                int id = Integer.parseInt(path.substring(path.lastIndexOf('/') + 1));
                if (method.equals("PUT")) {
                    Map<String, String> values = params(exchange);
                    boolean updated = repository.updateAssessment(
                            id,
                            limited(values, "title", 150),
                            limited(values, "subject", 100),
                            number(values, "maxMarks"));
                    if (!updated) {
                        send(exchange, 404, "{\"error\":\"Assessment not found\"}");
                        return;
                    }
                    send(exchange, 200, "{\"ok\":true}");
                    return;
                }
                if (method.equals("DELETE")) {
                    boolean deleted = repository.deleteAssessment(id);
                    if (!deleted) {
                        send(exchange, 404, "{\"error\":\"Assessment not found\"}");
                        return;
                    }
                    send(exchange, 200, "{\"ok\":true}");
                    return;
                }
            }

            if (path.equals("/api/results")) {
                if (method.equals("GET")) {
                    send(exchange, 200, resultsJson(repository.listResults()));
                    return;
                }
                if (method.equals("POST")) {
                    Map<String, String> values = params(exchange);
                    int studentId = Integer.parseInt(required(values, "studentId"));
                    int assessmentId = Integer.parseInt(required(values, "assessmentId"));
                    double marks = number(values, "marks");
                    repository.saveResult(studentId, assessmentId, marks);
                    send(exchange, 201, "{\"ok\":true}");
                    return;
                }
                if (method.equals("DELETE")) {
                    Map<String, String> values = params(exchange);
                    int studentId = Integer.parseInt(required(values, "studentId"));
                    int assessmentId = Integer.parseInt(required(values, "assessmentId"));
                    boolean deleted = repository.deleteResult(studentId, assessmentId);
                    if (!deleted) {
                        send(exchange, 404, "{\"error\":\"Result not found\"}");
                        return;
                    }
                    send(exchange, 200, "{\"ok\":true}");
                    return;
                }
            }

            if (path.equals("/api/attendance")) {
                if (method.equals("GET")) {
                    send(exchange, 200, attendanceJson(repository.listAttendance()));
                    return;
                }
                if (method.equals("POST")) {
                    Map<String, String> values = params(exchange);
                    LocalDate date = parseDate(required(values, "date"));
                    Attendance attendance = repository.saveAttendance(
                            Integer.parseInt(required(values, "studentId")),
                            limited(values, "subject", 100),
                            date,
                            required(values, "status"));
                    send(exchange, 201, attendance.toJson());
                    return;
                }
                if (method.equals("DELETE")) {
                    Map<String, String> values = params(exchange);
                    int studentId = Integer.parseInt(required(values, "studentId"));
                    LocalDate date = parseDate(required(values, "date"));
                    boolean deleted = repository.deleteAttendance(
                            studentId,
                            required(values, "subject"),
                            date);
                    if (!deleted) {
                        send(exchange, 404, "{\"error\":\"Attendance record not found\"}");
                        return;
                    }
                    send(exchange, 200, "{\"ok\":true}");
                    return;
                }
            }

            if (path.equals("/api/analytics") && method.equals("GET")) {
                send(exchange, 200, repository.analyticsJson());
                return;
            }

            send(exchange, 404, "{\"error\":\"Not found\"}");
        } catch (IllegalArgumentException exception) {
            send(exchange, 400, errorJson(exception.getMessage()));
        } catch (SQLException exception) {
            System.err.println("Database request failed: " + exception.getMessage());
            exception.printStackTrace(System.err);
            send(exchange, 500, "{\"error\":\"Database operation failed\"}");
        } catch (RuntimeException exception) {
            exception.printStackTrace(System.err);
            send(exchange, 500, "{\"error\":\"Unexpected server error\"}");
        }
    }

    // ---- optional accounts: none of these routes is needed to use the application ----

    private static void authRoutes(HttpExchange exchange, String path, String method) throws IOException {
        try {
            if (path.equals("/api/auth/me") && method.equals("GET")) {
                AuthService.Session session = auth.sessionFor(exchange);
                send(exchange, 200, "{\"signedIn\":" + (session != null)
                        + ",\"accountsAvailable\":" + auth.isAvailable()
                        + (session == null ? "" : ",\"username\":" + Student.q(session.getUsername())
                        + ",\"displayName\":" + Student.q(session.getDisplayName())) + "}");
                return;
            }
            if (path.equals("/api/auth/register") && method.equals("POST")) {
                Map<String, String> values = params(exchange);
                String token = auth.register(values.getOrDefault("username", "").trim(),
                        values.getOrDefault("displayName", ""), values.getOrDefault("password", ""));
                exchange.getResponseHeaders().add("Set-Cookie", AuthService.sessionCookie(token));
                send(exchange, 201, "{\"ok\":true}");
                return;
            }
            if (path.equals("/api/auth/login") && method.equals("POST")) {
                Map<String, String> values = params(exchange);
                String username = required(values, "username");
                String password = values.getOrDefault("password", "");
                if (password.isEmpty()) {
                    throw new IllegalArgumentException("password is required");
                }
                String token = auth.login(username, password,
                        exchange.getRemoteAddress().getAddress().getHostAddress());
                if (token == null) {
                    send(exchange, 401, "{\"error\":\"Invalid username or password\"}");
                    return;
                }
                exchange.getResponseHeaders().add("Set-Cookie", AuthService.sessionCookie(token));
                send(exchange, 200, "{\"ok\":true}");
                return;
            }
            if (path.equals("/api/auth/logout") && method.equals("POST")) {
                auth.logout(AuthService.readCookie(exchange, AuthService.COOKIE_NAME));
                exchange.getResponseHeaders().add("Set-Cookie", AuthService.clearedCookie());
                send(exchange, 200, "{\"ok\":true}");
                return;
            }
            send(exchange, 404, "{\"error\":\"Not found\"}");
        } catch (IllegalArgumentException exception) {
            send(exchange, 400, errorJson(exception.getMessage()));
        } catch (IllegalStateException exception) {
            boolean taken = exception.getMessage() != null && exception.getMessage().contains("taken");
            send(exchange, taken ? 409 : 429, errorJson(exception.getMessage()));
        } catch (SQLException exception) {
            exception.printStackTrace(System.err);
            send(exchange, 500, "{\"error\":\"Account operation failed\"}");
        }
    }

    private static String studentsJson(List<Student> students) {
        StringJoiner json = new StringJoiner(",", "[", "]");
        for (Student student : students) {
            json.add(student.toJson());
        }
        return json.toString();
    }

    private static String assessmentsJson(List<Assessment> assessments) {
        StringJoiner json = new StringJoiner(",", "[", "]");
        for (Assessment assessment : assessments) {
            json.add(assessment.toJson());
        }
        return json.toString();
    }

    private static String attendanceJson(List<Attendance> records) {
        StringJoiner json = new StringJoiner(",", "[", "]");
        for (Attendance record : records) {
            json.add(record.toJson());
        }
        return json.toString();
    }

    private static String resultsJson(List<Result> results) {
        StringJoiner json = new StringJoiner(",", "[", "]");
        for (Result result : results) {
            json.add("{\"studentId\":" + result.getStudentId()
                    + ",\"assessmentId\":" + result.getAssessmentId()
                    + ",\"marks\":" + result.getMarks() + "}");
        }
        return json.toString();
    }

    private static LocalDate parseDate(String value) {
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException exception) {
            throw new IllegalArgumentException("Date must use YYYY-MM-DD");
        }
    }

    private static String required(Map<String, String> values, String name) {
        String value = values.get(name);
        if (value == null || value.trim().isEmpty()) {
            throw new IllegalArgumentException(name + " is required");
        }
        return value.trim();
    }

    private static String limited(Map<String, String> values, String name, int maxLength) {
        String value = required(values, name);
        if (value.length() > maxLength) {
            throw new IllegalArgumentException(name + " must be " + maxLength + " characters or fewer");
        }
        return value;
    }

    private static String email(Map<String, String> values) {
        String value = values.getOrDefault("email", "").trim();
        if (value.length() > 254) {
            throw new IllegalArgumentException("email must be 254 characters or fewer");
        }
        if (!value.isEmpty() && !value.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")) {
            throw new IllegalArgumentException("Enter a valid email address");
        }
        return value;
    }

    private static double number(Map<String, String> values, String name) {
        try {
            double value = Double.parseDouble(required(values, name));
            if (!Double.isFinite(value)) {
                throw new NumberFormatException();
            }
            return value;
        } catch (NumberFormatException exception) {
            throw new IllegalArgumentException(name + " must be a number");
        }
    }

    private static String errorJson(String message) {
        return "{\"error\":" + Student.q(message == null ? "Invalid request" : message) + "}";
    }

    private static Map<String, String> params(HttpExchange exchange) throws IOException {
        String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        Map<String, String> values = new HashMap<>();
        for (String pair : body.split("&")) {
            if (pair.isEmpty()) {
                continue;
            }
            String[] parts = pair.split("=", 2);
            String key = URLDecoder.decode(parts[0], StandardCharsets.UTF_8);
            String value = parts.length > 1
                    ? URLDecoder.decode(parts[1], StandardCharsets.UTF_8)
                    : "";
            values.put(key, value);
        }
        return values;
    }

    private static void send(HttpExchange exchange, int code, String body) throws IOException {
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(code, bytes.length);
        exchange.getResponseBody().write(bytes);
        exchange.close();
    }

    private static void staticFiles(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        if (path.equals("/")) {
            path = "/index.html";
        }
        File file = new File("frontend" + path).getCanonicalFile();
        File root = new File("frontend").getCanonicalFile();
        if (!file.toPath().startsWith(root.toPath()) || !file.isFile()) {
            byte[] bytes = "Not found".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "text/plain; charset=utf-8");
            exchange.sendResponseHeaders(404, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
            return;
        }

        String type = "application/octet-stream";
        for (Map.Entry<String, String> entry : TYPES.entrySet()) {
            if (path.endsWith(entry.getKey())) {
                type = entry.getValue();
            }
        }
        byte[] bytes = java.nio.file.Files.readAllBytes(file.toPath());
        exchange.getResponseHeaders().set("Content-Type", type);
        exchange.getResponseHeaders().set("Cache-Control", "no-cache");
        exchange.sendResponseHeaders(200, bytes.length);
        exchange.getResponseBody().write(bytes);
        exchange.close();
    }
}
