package com.travelora.booking.dto;

import java.time.Instant;
import java.util.List;

/**
 * Standard JSON error body. Never contains stack traces, database
 * connection strings, credentials, fingerprints, or other users' booking data.
 */
public record ApiError(
        boolean success,
        int status,
        String error,
        String code,
        String message,
        List<String> details,
        Instant timestamp
) {
    public static ApiError of(int status, String error, String message, List<String> details) {
        return new ApiError(false, status, error, null, message, details, Instant.now());
    }

    public static ApiError of(int status, String error, String code, String message, List<String> details) {
        return new ApiError(false, status, error, code, message, details, Instant.now());
    }
}
