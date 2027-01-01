package com.travelora.booking.controller;

import com.travelora.booking.dto.BookingRequest;
import com.travelora.booking.exception.BookingNotFoundException;
import com.travelora.booking.model.Booking;
import com.travelora.booking.service.BookingService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * REST controller for the authoritative Java booking engine.
 * Emits PII-free Server-Timing headers and exposes idempotency-key status recovery.
 */
@RestController
@RequestMapping("/api/java/bookings")
public class BookingController {

    private final BookingService bookingService;

    public BookingController(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @PostMapping
    public ResponseEntity<Booking> createBooking(@Valid @RequestBody BookingRequest request) {
        BookingService.BookingResult result = bookingService.createBookingWithMetrics(request);
        HttpStatus status = result.idempotentReplay() ? HttpStatus.OK : HttpStatus.CREATED;
        String serverTiming = String.format(
                "validation;dur=%d, db;dur=%d, total;dur=%d",
                result.validationMs(), result.dbMs(), result.totalMs()
        );
        return ResponseEntity.status(status)
                .header("Server-Timing", serverTiming)
                .header("X-Booking-Engine", "travelora-java")
                .header("X-Idempotent-Replay", String.valueOf(result.idempotentReplay()))
                .body(result.booking());
    }

    // Recovery lookup by idempotency key (clientRequestId) so interrupted requests never double-book.
    @GetMapping("/by-request/{clientRequestId}")
    public ResponseEntity<Booking> getByClientRequestId(@PathVariable String clientRequestId) {
        Booking booking = bookingService.findByClientRequestId(clientRequestId)
                .orElseThrow(() -> new BookingNotFoundException(clientRequestId));
        return ResponseEntity.ok()
                .header("X-Booking-Engine", "travelora-java")
                .body(booking);
    }

    @GetMapping("/{bookingId}")
    public ResponseEntity<Booking> getBooking(@PathVariable String bookingId) {
        return ResponseEntity.ok(bookingService.getBookingById(bookingId));
    }

    @GetMapping("/user/{userId}")
    public ResponseEntity<List<Booking>> getUserBookings(@PathVariable String userId) {
        return ResponseEntity.ok(bookingService.getBookingsByUser(userId));
    }
}
