package com.travelora.booking.service;

import com.travelora.booking.dto.BookingRequest;
import com.travelora.booking.exception.BookingNotFoundException;
import com.travelora.booking.exception.IdempotencyConflictException;
import com.travelora.booking.exception.InvalidBookingException;
import com.travelora.booking.model.Booking;
import com.travelora.booking.model.Pricing;
import com.travelora.booking.repository.BookingRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Objects;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Authoritative Java booking engine: validates business rules, recomputes INR pricing,
 * enforces database-level atomic idempotency via insert-first semantics (eliminating
 * the redundant pre-insert read on fresh bookings), records PII-free lifecycle timings,
 * and persists bookings to MongoDB.
 */
@Service
public class BookingService {

    private static final Logger log = LoggerFactory.getLogger(BookingService.class);

    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Kolkata");
    private static final int MAX_ID_ATTEMPTS = 10;
    private static final double GST_RATE = 0.12;
    private static final double SERVICE_FEE = 350.0;
    private static final Set<String> ALLOWED_PAYMENT_METHODS = Set.of("upi", "card", "netbanking");
    private static final Set<Long> ALLOWED_DISCOUNTS = Set.of(0L, 500L, 1000L);

    private final BookingRepository bookingRepository;
    private final SecureRandom random = new SecureRandom();

    public record BookingResult(
            Booking booking,
            boolean idempotentReplay,
            long validationMs,
            long dbMs,
            long totalMs
    ) {}

    public BookingService(BookingRepository bookingRepository) {
        this.bookingRepository = bookingRepository;
    }

    public Booking createBooking(BookingRequest request) {
        return createBookingWithMetrics(request).booking();
    }

    public BookingResult createBookingWithMetrics(BookingRequest request) {
        long startNs = System.nanoTime();
        String idempotencyKey = normalizeIdempotencyKey(request.clientRequestId());

        LocalDate travelDate = parseTravelDate(request.travelDate());
        if (travelDate.isBefore(LocalDate.now(BUSINESS_ZONE))) {
            throw new InvalidBookingException("travelDate cannot be in the past");
        }

        String paymentMethod = valueOrDefault(request.paymentMethod(), "upi").toLowerCase();
        if (!ALLOWED_PAYMENT_METHODS.contains(paymentMethod)) {
            throw new InvalidBookingException("paymentMethod must be one of: upi, card, netbanking");
        }

        Pricing authoritativePricing = validateAndNormalizePricing(request.pricing(), request.travellersCount());
        long validationDoneNs = System.nanoTime();
        long validationMs = nanosToMs(validationDoneNs - startNs);

        Booking booking = new Booking();
        booking.setUserId(valueOrDefault(request.userId(), "guest-user"));
        booking.setPackageId(valueOrDefault(request.packageId(), "custom-pkg"));
        booking.setPackageName(valueOrDefault(request.packageName(), "Custom Travel Package"));
        booking.setDestination(request.destination().trim());
        booking.setDuration(valueOrDefault(request.duration(), "4 Days / 3 Nights"));
        booking.setTravelDate(request.travelDate());
        booking.setTravellersCount(request.travellersCount());
        booking.setTravellersList(request.travellersList());
        booking.setRoomTierName(valueOrDefault(request.roomTierName(), "Standard Deluxe Room"));
        booking.setContact(request.contact());
        booking.setPricing(authoritativePricing);
        booking.setPaymentMethod(paymentMethod);
        booking.setPaymentStatus("SIMULATED_CONFIRMED");
        booking.setClientRequestId(idempotencyKey);
        booking.setStatus("CONFIRMED");
        booking.setCreatedAt(Instant.now());

        long dbStartNs = System.nanoTime();
        SaveOutcome outcome = saveWithUniqueBookingId(booking, idempotencyKey);
        long dbMs = nanosToMs(System.nanoTime() - dbStartNs);
        long totalMs = nanosToMs(System.nanoTime() - startNs);

        log.info("event=booking_processed booking_id={} outcome={} idempotent_replay={} attempts={} validation_ms={} db_ms={} total_ms={}",
                outcome.booking().getBookingId(),
                outcome.idempotentReplay() ? "REPLAY" : "CREATED",
                outcome.idempotentReplay(),
                outcome.attempts(),
                validationMs,
                dbMs,
                totalMs);

        return new BookingResult(outcome.booking(), outcome.idempotentReplay(), validationMs, dbMs, totalMs);
    }

    public Booking getBookingById(String bookingId) {
        return bookingRepository.findByBookingId(bookingId)
                .orElseThrow(() -> new BookingNotFoundException(bookingId));
    }

    public Optional<Booking> findByClientRequestId(String clientRequestId) {
        String key = normalizeIdempotencyKey(clientRequestId);
        if (key == null) {
            return Optional.empty();
        }
        return bookingRepository.findByClientRequestId(key);
    }

    public List<Booking> getBookingsByUser(String userId) {
        long startNs = System.nanoTime();
        List<Booking> bookings = bookingRepository.findByUserIdOrderByCreatedAtDesc(userId);
        log.info("event=user_bookings_loaded count={} db_ms={}", bookings.size(), nanosToMs(System.nanoTime() - startNs));
        return bookings;
    }

    private static Pricing validateAndNormalizePricing(Pricing input, int travellersCount) {
        if (input == null) {
            throw new InvalidBookingException("pricing details are required");
        }
        if (Double.isNaN(input.getTotal()) || Double.isInfinite(input.getTotal()) || input.getTotal() <= 0) {
            throw new InvalidBookingException("pricing.total must be greater than zero");
        }
        if (input.getBasePrice() < 0 || input.getRoomCost() < 0 || input.getInsuranceCost() < 0
                || input.getTaxes() < 0 || input.getServiceFee() < 0 || input.getDiscount() < 0) {
            throw new InvalidBookingException("pricing components cannot be negative");
        }

        long roundedDiscount = Math.round(input.getDiscount());
        if (Math.abs(input.getDiscount() - roundedDiscount) > 0.01 || !ALLOWED_DISCOUNTS.contains(roundedDiscount)) {
            throw new InvalidBookingException("Invalid promotional discount amount");
        }

        if (input.getBasePrice() > 0) {
            double basePrice = Math.round(input.getBasePrice());
            double baseSubtotal = Math.round(basePrice * travellersCount);
            double roomCost = Math.round(input.getRoomCost());
            double insuranceCost = Math.round(input.getInsuranceCost());
            double subtotal = baseSubtotal + roomCost + insuranceCost;

            if (roundedDiscount > subtotal) {
                throw new InvalidBookingException("pricing.discount cannot exceed subtotal");
            }

            double taxes = Math.round(subtotal * GST_RATE);
            double serviceFee = SERVICE_FEE;
            double total = Math.max(0.0, subtotal + taxes + serviceFee - roundedDiscount);

            Pricing normalized = new Pricing();
            normalized.setBasePrice(basePrice);
            normalized.setTravellerCount(travellersCount);
            normalized.setBaseSubtotal(baseSubtotal);
            normalized.setRoomCost(roomCost);
            normalized.setInsuranceCost(insuranceCost);
            normalized.setSubtotal(subtotal);
            normalized.setTaxes(taxes);
            normalized.setServiceFee(serviceFee);
            normalized.setDiscount(roundedDiscount);
            normalized.setTotal(total);
            return normalized;
        }

        Pricing legacy = new Pricing();
        legacy.setTravellerCount(travellersCount);
        legacy.setDiscount(roundedDiscount);
        legacy.setTotal(Math.round(input.getTotal()));
        return legacy;
    }

    private record SaveOutcome(Booking booking, boolean idempotentReplay, int attempts) {}

    /**
     * Insert-first strategy: persists in a single MongoDB round trip on the happy path.
     * Unique indexes on bookingId and sparse clientRequestId enforce atomicity; on
     * DuplicateKeyException we check clientRequestId to return the original booking.
     */
    private SaveOutcome saveWithUniqueBookingId(Booking booking, String idempotencyKey) {
        for (int attempt = 1; attempt <= MAX_ID_ATTEMPTS; attempt++) {
            String candidate = generateBookingId();
            if (attempt > 1 && bookingRepository.existsByBookingId(candidate)) {
                continue;
            }
            booking.setId(null);
            booking.setBookingId(candidate);
            try {
                return new SaveOutcome(bookingRepository.save(booking), false, attempt);
            } catch (DuplicateKeyException collision) {
                if (idempotencyKey != null) {
                    Optional<Booking> existingOpt = bookingRepository.findByClientRequestId(idempotencyKey);
                    if (existingOpt.isPresent()) {
                        Booking existing = existingOpt.get();
                        // 1. Cross-user collision protection: never disclose another user's booking.
                        if (!Objects.equals(normalizeOwner(existing.getUserId()), normalizeOwner(booking.getUserId()))) {
                            log.warn("event=idempotency_conflict reason=owner_mismatch");
                            throw new IdempotencyConflictException();
                        }
                        // 2. Conflicting payload protection: compare canonical authoritative intent.
                        if (!MessageDigest.isEqual(computeRequestFingerprint(existing), computeRequestFingerprint(booking))) {
                            log.warn("event=idempotency_conflict reason=payload_mismatch");
                            throw new IdempotencyConflictException();
                        }
                        return new SaveOutcome(existing, true, attempt);
                    }
                }
            }
        }
        throw new IllegalStateException("Could not generate a unique booking ID");
    }

    String generateBookingId() {
        int number = 10000 + random.nextInt(90000);
        return "TRV-" + LocalDate.now(BUSINESS_ZONE).getYear() + "-" + number;
    }

    private static long nanosToMs(long nanos) {
        return Math.max(0L, nanos / 1_000_000L);
    }

    private static LocalDate parseTravelDate(String value) {
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException | NullPointerException ex) {
            throw new InvalidBookingException("travelDate must be a valid date in the format YYYY-MM-DD");
        }
    }

    private static String normalizeIdempotencyKey(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() > 128 ? trimmed.substring(0, 128) : trimmed;
    }

    /**
     * Deterministic SHA-256 fingerprint over canonical, server-validated booking intent.
     * Independent of JSON key ordering and never persisted or exposed to clients.
     */
    static byte[] computeRequestFingerprint(Booking b) {
        Pricing p = b.getPricing();
        String canonical = String.join("|",
                normalizeOwner(b.getUserId()),
                normalizeField(b.getPackageId()),
                normalizeField(b.getDestination()),
                normalizeField(b.getTravelDate()),
                String.valueOf(b.getTravellersCount()),
                normalizeField(b.getRoomTierName()),
                normalizeField(b.getPaymentMethod()),
                String.valueOf(p == null ? 0L : Math.round(p.getBasePrice())),
                String.valueOf(p == null ? 0L : Math.round(p.getRoomCost())),
                String.valueOf(p == null ? 0L : Math.round(p.getInsuranceCost())),
                String.valueOf(p == null ? 0L : Math.round(p.getDiscount())),
                String.valueOf(p == null ? 0L : Math.round(p.getTotal()))
        );
        try {
            return MessageDigest.getInstance("SHA-256")
                    .digest(canonical.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    private static String normalizeOwner(String userId) {
        return valueOrDefault(userId, "guest-user");
    }

    private static String normalizeField(String value) {
        return value == null ? "" : value.trim().toLowerCase(java.util.Locale.ROOT);
    }

    private static String valueOrDefault(String value, String fallback) {
        return (value == null || value.isBlank()) ? fallback : value.trim();
    }
}
