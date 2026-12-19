package com.travelora.booking.service;

import com.travelora.booking.dto.BookingRequest;
import com.travelora.booking.exception.BookingNotFoundException;
import com.travelora.booking.exception.InvalidBookingException;
import com.travelora.booking.model.Booking;
import com.travelora.booking.model.Contact;
import com.travelora.booking.model.Pricing;
import com.travelora.booking.repository.BookingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DuplicateKeyException;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Plain unit tests (no Spring context, no database): the repository is a Mockito mock. */
class BookingServiceTest {

    private BookingRepository repository;
    private BookingService service;

    @BeforeEach
    void setUp() {
        repository = mock(BookingRepository.class);
        service = new BookingService(repository);
        when(repository.save(any(Booking.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void createBookingGeneratesIdSetsStatusAndSaves() {
        Booking saved = service.createBooking(validRequest(LocalDate.now().plusDays(10).toString()));

        assertThat(saved.getBookingId()).matches("TRV-\\d{4}-\\d{5}");
        assertThat(saved.getStatus()).isEqualTo("CONFIRMED");
        assertThat(saved.getCreatedAt()).isNotNull();
        assertThat(saved.getUserId()).isEqualTo("guest-user");
        assertThat(saved.getDestination()).isEqualTo("Goa");
        verify(repository).save(any(Booking.class));
    }

    @Test
    void createBookingRejectsPastTravelDate() {
        assertThatThrownBy(() -> service.createBooking(validRequest("2020-01-01")))
                .isInstanceOf(InvalidBookingException.class)
                .hasMessageContaining("past");
    }

    @Test
    void createBookingRejectsImpossibleDate() {
        assertThatThrownBy(() -> service.createBooking(validRequest("2026-13-45")))
                .isInstanceOf(InvalidBookingException.class);
    }

    @Test
    void createBookingRejectsZeroTotal() {
        Pricing pricing = new Pricing();
        pricing.setTotal(0);
        BookingRequest request = new BookingRequest("u1", "p1", "Pkg", "Goa", "4D/3N",
                LocalDate.now().plusDays(5).toString(), 2, List.of(), "Standard", contact(), pricing, "upi");

        assertThatThrownBy(() -> service.createBooking(request)).isInstanceOf(InvalidBookingException.class);
    }

    @Test
    void createBookingSetsSimulatedConfirmedPaymentStatus() {
        Booking saved = service.createBooking(validRequest(LocalDate.now().plusDays(10).toString()));
        assertThat(saved.getPaymentStatus()).isEqualTo("SIMULATED_CONFIRMED");
    }

    @Test
    void createBookingReturnsExistingRecordForDuplicateClientRequestId() {
        Booking existing = new Booking();
        existing.setBookingId("TRV-2026-55555");
        existing.setStatus("CONFIRMED");
        existing.setPaymentStatus("SIMULATED_CONFIRMED");
        when(repository.findByClientRequestId("req-abc-123")).thenReturn(Optional.of(existing));

        Pricing pricing = new Pricing();
        pricing.setTotal(29998);
        BookingRequest req = new BookingRequest("u1", "p1", "Goa Escape", "Goa", "4D/3N",
                LocalDate.now().plusDays(10).toString(), 2, List.of(), "Standard", contact(), pricing, "upi", "req-abc-123");

        Booking result = service.createBooking(req);
        assertThat(result.getBookingId()).isEqualTo("TRV-2026-55555");
        verify(repository, times(0)).save(any(Booking.class));
    }

    @Test
    void createBookingRetriesWhenBookingIdAlreadyExists() {
        when(repository.save(any(Booking.class)))
                .thenThrow(new DuplicateKeyException("dup"))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(repository.existsByBookingId(anyString())).thenReturn(true, false);

        Booking saved = service.createBooking(validRequest(LocalDate.now().plusDays(10).toString()));

        assertThat(saved.getBookingId()).isNotNull();
        verify(repository, times(2)).existsByBookingId(anyString());
        verify(repository, times(2)).save(any(Booking.class));
    }

    @Test
    void createBookingRetriesOnDuplicateKeyError() {
        when(repository.save(any(Booking.class)))
                .thenThrow(new DuplicateKeyException("duplicate"))
                .thenAnswer(invocation -> invocation.getArgument(0));

        Booking saved = service.createBooking(validRequest(LocalDate.now().plusDays(10).toString()));

        assertThat(saved.getBookingId()).isNotNull();
        ArgumentCaptor<Booking> captor = ArgumentCaptor.forClass(Booking.class);
        verify(repository, times(2)).save(captor.capture());
    }

    @Test
    void getBookingByIdThrowsWhenMissing() {
        when(repository.findByBookingId("TRV-2026-00000")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getBookingById("TRV-2026-00000"))
                .isInstanceOf(BookingNotFoundException.class);
    }

    @Test
    void getBookingByIdReturnsBookingWhenFound() {
        Booking booking = new Booking();
        booking.setBookingId("TRV-2026-12345");
        when(repository.findByBookingId("TRV-2026-12345")).thenReturn(Optional.of(booking));

        assertThat(service.getBookingById("TRV-2026-12345").getBookingId()).isEqualTo("TRV-2026-12345");
    }

    @Test
    void getBookingsByUserDelegatesToRepository() {
        when(repository.findByUserIdOrderByCreatedAtDesc("u1")).thenReturn(List.of(new Booking()));

        assertThat(service.getBookingsByUser("u1")).hasSize(1);
    }


    @Test
    void createBookingRecomputesAuthoritativeTotalFromBasePrice() {
        Pricing tampered = new Pricing();
        tampered.setBasePrice(14999);
        tampered.setRoomCost(5000);
        tampered.setInsuranceCost(998);
        tampered.setDiscount(500);
        tampered.setTotal(1); // tampered client total

        BookingRequest request = new BookingRequest("u1", "pkg-1", "Goa Escape", "Goa", "4 Days / 3 Nights",
                LocalDate.now().plusDays(7).toString(), 2, List.of(), "Premium", contact(), tampered, "upi");

        Booking saved = service.createBooking(request);
        double expectedSubtotal = (14999 * 2) + 5000 + 998; // 35996
        double expectedTaxes = Math.round(expectedSubtotal * 0.12); // 4320
        assertThat(saved.getPricing().getSubtotal()).isEqualTo(expectedSubtotal);
        assertThat(saved.getPricing().getTaxes()).isEqualTo(expectedTaxes);
        assertThat(saved.getPricing().getServiceFee()).isEqualTo(350);
        assertThat(saved.getPricing().getTotal()).isEqualTo(expectedSubtotal + expectedTaxes + 350 - 500);
    }

    @Test
    void createBookingRejectsInvalidDiscountAndPaymentMethod() {
        Pricing badDiscount = new Pricing();
        badDiscount.setBasePrice(14999);
        badDiscount.setDiscount(9999);
        badDiscount.setTotal(20000);
        BookingRequest badDiscountReq = new BookingRequest("u1", "pkg-1", "Goa Escape", "Goa", "4D/3N",
                LocalDate.now().plusDays(7).toString(), 2, List.of(), "Standard", contact(), badDiscount, "upi");
        assertThatThrownBy(() -> service.createBooking(badDiscountReq)).isInstanceOf(InvalidBookingException.class);

        Pricing okPricing = new Pricing();
        okPricing.setTotal(29998);
        BookingRequest badMethodReq = new BookingRequest("u1", "pkg-1", "Goa Escape", "Goa", "4D/3N",
                LocalDate.now().plusDays(7).toString(), 2, List.of(), "Standard", contact(), okPricing, "crypto");
        assertThatThrownBy(() -> service.createBooking(badMethodReq)).isInstanceOf(InvalidBookingException.class);
    }
    // ---- helpers ----
    private static Contact contact() {
        Contact contact = new Contact();
        contact.setName("Test User");
        contact.setEmail("test@example.com");
        contact.setPhone("9999999999");
        return contact;
    }

    private static BookingRequest validRequest(String travelDate) {
        Pricing pricing = new Pricing();
        pricing.setTotal(29998);
        return new BookingRequest(null, null, null, "Goa", null, travelDate, 2, List.of(),
                null, contact(), pricing, null);
    }
}
