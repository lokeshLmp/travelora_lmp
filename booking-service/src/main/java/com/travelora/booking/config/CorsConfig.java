package com.travelora.booking.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.Arrays;

/**
 * Restrictive CORS configuration. Browsers communicate exclusively through the
 * Node.js gateway, so cross-origin browser access to Java defaults to disabled.
 * Wildcard ("*") entries are stripped. Note: CORS is never used as authentication;
 * InternalGatewayAuthFilter enforces service-to-service access control.
 */
@Configuration
public class CorsConfig implements WebMvcConfigurer {

    private final String[] allowedOrigins;

    public CorsConfig(@Value("${app.cors.allowed-origins:}") String[] rawOrigins) {
        this.allowedOrigins = Arrays.stream(rawOrigins == null ? new String[0] : rawOrigins)
                .map(String::trim)
                .filter(o -> !o.isEmpty() && !"*".equals(o))
                .toArray(String[]::new);
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        if (allowedOrigins.length == 0) {
            return;
        }
        registry.addMapping("/api/**")
                .allowedOrigins(allowedOrigins)
                .allowedMethods("GET", "POST", "OPTIONS")
                .allowedHeaders("Content-Type");
    }
}
