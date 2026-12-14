import com.sun.net.httpserver.HttpExchange;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.SQLException;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

/**
 * OPTIONAL accounts. Nothing in the application requires an account; signing in
 * only personalises the profile menu. Passwords are stored as salted
 * PBKDF2-HMAC-SHA256 hashes. Sessions live in memory and travel in an HttpOnly,
 * SameSite=Strict cookie.
 */
public class AuthService {
    public static final String COOKIE_NAME = "SP_SESSION";
    private static final long SESSION_SECONDS = 8 * 60 * 60;
    private static final int PBKDF2_ITERATIONS = 120_000;
    private static final int MAX_FAILED_ATTEMPTS = 5;
    private static final long LOCKOUT_SECONDS = 60;
    private static final Pattern USERNAME = Pattern.compile("[A-Za-z0-9_.-]{3,40}");

    public static class Session {
        final String username;
        final String displayName;
        volatile Instant expires;

        Session(String username, String displayName, Instant expires) {
            this.username = username;
            this.displayName = displayName;
            this.expires = expires;
        }

        public String getUsername() { return username; }
        public String getDisplayName() { return displayName; }
    }

    public static class UserAccount {
        final String username;
        final String displayName;
        final String salt;
        final String hash;

        public UserAccount(String username, String displayName, String salt, String hash) {
            this.username = username;
            this.displayName = displayName;
            this.salt = salt;
            this.hash = hash;
        }
    }

    private static class Attempts {
        int failures;
        Instant lockedUntil = Instant.EPOCH;
    }

    private final JdbcRepository repository;
    private final SecureRandom random = new SecureRandom();
    private final Map<String, Session> sessions = new ConcurrentHashMap<>();
    private final Map<String, Attempts> attempts = new ConcurrentHashMap<>();
    private volatile boolean available;

    public AuthService(JdbcRepository repository) {
        this.repository = repository;
    }

    /** Prepares the users table. A failure only disables optional accounts; the app keeps working. */
    public void initialise() {
        try {
            repository.ensureUsersTable();
            available = true;
        } catch (SQLException exception) {
            available = false;
            System.err.println("Optional accounts are unavailable: " + exception.getMessage());
        }
    }

    public boolean isAvailable() {
        return available;
    }

    /** Creates an account and returns a session token. Throws IllegalArgumentException for bad input. */
    public String register(String username, String displayName, String password) throws SQLException {
        requireAvailable();
        if (username == null || !USERNAME.matcher(username).matches()) {
            throw new IllegalArgumentException("Username must be 3-40 characters: letters, numbers, dot, dash or underscore");
        }
        if (password == null || password.length() < 8) {
            throw new IllegalArgumentException("Password must be at least 8 characters");
        }
        if (password.length() > 200) {
            throw new IllegalArgumentException("Password is too long");
        }
        String name = displayName == null || displayName.trim().isEmpty() ? username : displayName.trim();
        if (name.length() > 150) {
            throw new IllegalArgumentException("Display name must be 150 characters or fewer");
        }
        if (repository.findUser(username) != null) {
            throw new IllegalStateException("That username is already taken");
        }
        String salt = randomToken(16);
        try {
            repository.createUser(new UserAccount(username, name, salt, hash(password, salt)));
        } catch (SQLException duplicate) {
            if (repository.findUser(username) != null) {
                throw new IllegalStateException("That username is already taken");
            }
            throw duplicate;
        }
        return startSession(new UserAccount(username, name, salt, ""));
    }

    /** Returns a session token, or null for wrong credentials. Throws IllegalStateException when throttled. */
    public String login(String username, String password, String clientKey) throws SQLException {
        requireAvailable();
        String key = clientKey + "|" + username.toLowerCase(Locale.ROOT);
        Attempts state = attempts.computeIfAbsent(key, k -> new Attempts());
        synchronized (state) {
            if (Instant.now().isBefore(state.lockedUntil)) {
                long wait = Math.max(1, state.lockedUntil.getEpochSecond() - Instant.now().getEpochSecond());
                throw new IllegalStateException("Too many failed attempts. Try again in " + wait + " seconds.");
            }
        }

        UserAccount account = repository.findUser(username);
        String salt = account != null ? account.salt : "AAAAAAAAAAAAAAAAAAAAAA";
        String candidate = hash(password, salt);
        boolean ok = account != null && MessageDigest.isEqual(
                candidate.getBytes(java.nio.charset.StandardCharsets.UTF_8),
                account.hash.getBytes(java.nio.charset.StandardCharsets.UTF_8));

        synchronized (state) {
            if (!ok) {
                if (++state.failures >= MAX_FAILED_ATTEMPTS) {
                    state.failures = 0;
                    state.lockedUntil = Instant.now().plusSeconds(LOCKOUT_SECONDS);
                }
                return null;
            }
            state.failures = 0;
        }
        return startSession(account);
    }

    public void logout(String token) {
        if (token != null) {
            sessions.remove(token);
        }
    }

    /** The signed-in session for this request, or null for a guest. Never required by any data route. */
    public Session sessionFor(HttpExchange exchange) {
        String token = readCookie(exchange, COOKIE_NAME);
        Session session = token == null ? null : sessions.get(token);
        if (session != null && Instant.now().isAfter(session.expires)) {
            sessions.remove(token);
            return null;
        }
        return session;
    }

    public static String readCookie(HttpExchange exchange, String name) {
        List<String> headers = exchange.getRequestHeaders().get("Cookie");
        if (headers == null) {
            return null;
        }
        for (String header : headers) {
            for (String part : header.split(";")) {
                String[] pair = part.trim().split("=", 2);
                if (pair.length == 2 && pair[0].equals(name)) {
                    return pair[1];
                }
            }
        }
        return null;
    }

    public static String sessionCookie(String token) {
        return COOKIE_NAME + "=" + token + "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" + SESSION_SECONDS;
    }

    public static String clearedCookie() {
        return COOKIE_NAME + "=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0";
    }

    private String startSession(UserAccount account) {
        String token = randomToken(32);
        sessions.put(token, new Session(account.username, account.displayName,
                Instant.now().plusSeconds(SESSION_SECONDS)));
        return token;
    }

    private void requireAvailable() {
        if (!available) {
            throw new IllegalStateException("Accounts are unavailable right now. You can keep using the app without one.");
        }
    }

    private String hash(String password, String salt) {
        try {
            PBEKeySpec spec = new PBEKeySpec(password.toCharArray(),
                    Base64.getUrlDecoder().decode(salt), PBKDF2_ITERATIONS, 256);
            byte[] bytes = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        } catch (Exception exception) {
            throw new IllegalStateException("Password hashing is unavailable", exception);
        }
    }

    private String randomToken(int bytes) {
        byte[] data = new byte[bytes];
        random.nextBytes(data);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(data);
    }
}
