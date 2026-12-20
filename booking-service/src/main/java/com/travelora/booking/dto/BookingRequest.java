package com.travelora.booking.dto;

import com.travelora.booking.model.Contact;
import com.travelora.booking.model.Pricing;
import com.travelora.booking.model.Traveller;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.util.List;

/**
 * The JSON body accepted by POST /api/java/bookings.
 *
 * Contains ONLY client-supplied fields. Server-controlled fields
 * (id, bookingId, status, paymentStatus, createdAt) are deliberately absent.
 * clientRequestId is an optional idempotency key preventing duplicate bookings.
 */
public record BookingRequest(
        String userId,
        String packageId,
        String packageName,

        @NotBlank(message = "destination is required")
        String destination,

        String duration,

        @NotBlank(message = "travelDate is required")
        @Pattern(regexp = "\\d{4}-\\d{2}-\\d{2}", message = "travelDate must use the format YYYY-MM-DD")
        String travelDate,

        @NotNull(message = "travellersCount is required")
        @Min(value = 1, message = "travellersCount must be at least 1")
        @Max(value = 50, message = "travellersCount must not be more than 50")
        Integer travellersCount,

        List<@Valid Traveller> travellersList,

        String roomTierName,

        @NotNull(message = "contact details are required")
        @Valid
        Contact contact,

        @NotNull(message = "pricing details are required")
        @Valid
        Pricing pricing,

        String paymentMethod,

        String clientRequestId
) {
    /** Backwards-compatible constructor without idempotency key. */
    public BookingRequest(
            String userId,
            String packageId,
            String packageName,
            String destination,
            String duration,
            String travelDate,
            int travellersCount,
            List<Traveller> travellersList,
            String roomTierName,
            Contact contact,
            Pricing pricing,
            String paymentMethod
    ) {
        this(userId, packageId, packageName, destination, duration, travelDate,
                travellersCount, travellersList, roomTierName, contact, pricing, paymentMethod, null);
    }
}