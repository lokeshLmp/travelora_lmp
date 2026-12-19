package com.travelora.booking.service;

import com.travelora.booking.dto.BookingRequest;
import com.travelora.booking.exception.BookingNotFoundException;
import com.travelora.booking.exception.InvalidBookingException;
import com.travelora.booking.model.Booking;
import com.travelora.booking.model.Pricing;
import com.travelora.booking.repository.BookingRepository;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Business logic for bookings: validates business rules, enforces idempotency via
 * clientRequestId, verifies and recalculates authoritative INR pricing, generates
 * a unique booking ID, sets server-controlled fields, and persists through MongoDB.
 */
@Service
public class BookingService {

    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Kolkata");
    private static final int MAX_ID_ATTEMPTS = 10;
    private static final double GST_RATE = 0.12;
    private static final double SERVICE_FEE = 350.0;
    private static final Set<String> ALLOWED_PAYMENT_METHODS = Set.of("upi", "card", "netbanking");
    private static final Set<Long> ALLOWED_DISCOUNTS = Set.of(0L, 500L, 1000L);

    private final BookingRepository bookingRepository;
    private final SecureRandom random = new SecureRandom();

    public BookingService(BookingRepository bookingRepository) {
        this.bookingRepository = bookingRepository;
    }

    public Booking createBooking(BookingRequest request) {
        String idempotencyKey = normalizeIdempotencyKey(request.clientRequestId());
        if (idempotencyKey != null) {
            Optional<Booking> existing = bookingRepository.findByClientRequestId(idempotencyKey);
            if (existing.isPresent()) {
                return existing.get();
            }
        }

        LocalDate travelDate = parseTravelDate(request.travelDate());
        if (travelDate.isBefore(LocalDate.now(BUSINESS_ZONE))) {
            throw new InvalidBookingException("travelDate cannot be in the past");
        }

        String paymentMethod = valueOrDefault(request.paymentMethod(), "upi").toLowerCase();
        if (!ALLOWED_PAYMENT_METHODS.contains(paymentMethod)) {
            throw new InvalidBookingException("paymentMethod must be one of: upi, card, netbanking");
        }

        Pricing authoritativePricing = validateAndNormalizePricing(request.pricing(), request.travellersCount());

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

        return saveWithUniqueBookingId(booking, idempotencyKey);
    }

    public Booking getBookingById(String bookingId) {
        return bookingRepository.findByBookingId(bookingId)
                .orElseThrow(() -> new BookingNotFoundException(bookingId));
    }

    public List<Booking> getBookingsByUser(String userId) {
        return bookingRepository.findByUserIdOrderByCreatedAtDesc(userId);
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

    /** Attempts save directly on first pass (saving a MongoDB round-trip), retrying on collision. */
    private Booking saveWithUniqueBookingId(Booking booking, String idempotencyKey) {
        for (int attempt = 1; attempt <= MAX_ID_ATTEMPTS; attempt++) {
            String candidate = generateBookingId();
            if (attempt > 1 && bookingRepository.existsByBookingId(candidate)) {
                continue;
            }
            booking.setId(null);
            booking.setBookingId(candidate);
            try {
                return bookingRepository.save(booking);
            } catch (DuplicateKeyException collision) {
                if (idempotencyKey != null) {
                    Optional<Booking> concurrent = bookingRepository.findByClientRequestId(idempotencyKey);
                    if (concurrent.isPresent()) {
                        return concurrent.get();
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

    private static String valueOrDefault(String value, String fallback) {
        return (value == null || value.isBlank()) ? fallback : value.trim();
    }
}