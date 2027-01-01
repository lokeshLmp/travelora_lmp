package com.travelora.booking.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Set;

/**
 * Service-to-service authentication filter ensuring booking endpoints are only
 * reachable through the authorized Node.js gateway. Separate from user JWT auth.
 * Uses constant-time comparison and never logs secrets or presented header values.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class InternalGatewayAuthFilter extends OncePerRequestFilter {

    public static final String HEADER_NAME = "X-Internal-Gateway-Key";
    private static final Logger log = LoggerFactory.getLogger(InternalGatewayAuthFilter.class);
    private static final Set<String> PUBLIC_HEALTH_PATHS = Set.of(
            "/",
            "/api/java/health",
            "/api/java/health/db"
    );

    private final byte[] expectedKeyBytes;
    private final boolean configured;
    private final boolean required;

    public InternalGatewayAuthFilter(
            @Value("${app.internal-gateway.secret:}") String secret,
            @Value("${app.internal-gateway.require:true}") boolean required
    ) {
        String trimmed = secret == null ? "" : secret.trim();
        this.configured = !trimmed.isEmpty();
        this.expectedKeyBytes = trimmed.getBytes(StandardCharsets.UTF_8);
        this.required = required;
        if (!this.configured) {
            if (this.required) {
                log.warn("event=internal_gateway_secret_missing mode=FAIL_CLOSED");
            } else {
                log.warn("event=internal_gateway_secret_missing mode=DISABLED_DEV_ONLY");
            }
        }
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        // Default-deny: only exact, unencoded public health paths bypass gateway auth.
        return PUBLIC_HEALTH_PATHS.contains(request.getRequestURI());
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        if (!required) {
            filterChain.doFilter(request, response);
            return;
        }

        if (!configured) {
            writeError(response, HttpServletResponse.SC_SERVICE_UNAVAILABLE,
                    "Service unavailable", "GATEWAY_AUTH_NOT_CONFIGURED",
                    "Booking gateway authentication is not configured.");
            return;
        }

        String presented = request.getHeader(HEADER_NAME);
        if (presented == null || presented.isBlank()) {
            log.warn("event=gateway_auth_rejected reason=missing method={}", request.getMethod());
            writeError(response, HttpServletResponse.SC_UNAUTHORIZED,
                    "Unauthorized", "GATEWAY_AUTH_REQUIRED", "Access denied.");
            return;
        }

        byte[] actualBytes = presented.trim().getBytes(StandardCharsets.UTF_8);
        if (!MessageDigest.isEqual(expectedKeyBytes, actualBytes)) {
            log.warn("event=gateway_auth_rejected reason=invalid method={}", request.getMethod());
            writeError(response, HttpServletResponse.SC_UNAUTHORIZED,
                    "Unauthorized", "GATEWAY_AUTH_INVALID", "Access denied.");
            return;
        }

        filterChain.doFilter(request, response);
    }

    private static void writeError(
            HttpServletResponse response,
            int status,
            String error,
            String code,
            String message
    ) throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        String json = String.format(
                "{\"success\":false,\"status\":%d,\"error\":\"%s\",\"code\":\"%s\",\"message\":\"%s\",\"details\":[],\"timestamp\":\"%s\"}",
                status, error, code, message, Instant.now()
        );
        response.getWriter().write(json);
    }
}
