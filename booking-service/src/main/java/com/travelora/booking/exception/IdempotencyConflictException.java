package com.travelora.booking.exception;

/**
 * Raised when a clientRequestId collides across different users or is reused
 * with a conflicting normalized booking payload. Maps to HTTP 409 without
 * leaking any information about the existing reservation.
 */
public class IdempotencyConflictException extends RuntimeException {
    public IdempotencyConflictException() {
        super("This booking request key has already been used for a different reservation.");
    }
}
