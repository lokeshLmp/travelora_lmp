package com.travelora.booking.config;

import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

class InternalGatewayAuthFilterTest {

    private static final String SECRET = "super-secret-value";

    @Test
    void allowsPublicHealthEndpointsWithoutSecret() throws Exception {
        InternalGatewayAuthFilter filter = new InternalGatewayAuthFilter(SECRET, true);
        for (String path : new String[]{"/", "/api/java/health", "/api/java/health/db"}) {
            MockHttpServletRequest req = new MockHttpServletRequest("GET", path);
            MockHttpServletResponse res = new MockHttpServletResponse();
            FilterChain chain = mock(FilterChain.class);
            filter.doFilter(req, res, chain);
            verify(chain).doFilter(req, res);
        }
    }

    @Test
    void blocksMissingAndInvalidCredentialsAcrossAllDirectEncodedAndNormalizedPaths() throws Exception {
        InternalGatewayAuthFilter filter = new InternalGatewayAuthFilter(SECRET, true);
        List<String> protectedVariants = List.of(
                "/%61pi/java/bookings/TRV-2027-12345",
                "/api/java/%62ookings/TRV-2027-12345",
                "/api/java/bookings/TRV-2027-12345",
                "/api/java/bookings/by-request/abc-123",
                "/api/java/bookings/user/usr-alice",
                "/api/java/bookings;v=1/TRV-2027-12345",
                "/api/java/bookings/./TRV-2027-12345",
                "//api/java/bookings/TRV-2027-12345",
                "/api/java/health/../bookings/TRV-2027-12345",
                "/api/java/health%2fdb",
                "/api/java/health/",
                "/%2fapi/java/bookings/TRV-2027-12345"
        );

        for (String path : protectedVariants) {
            MockHttpServletRequest missingReq = new MockHttpServletRequest("GET", path);
            MockHttpServletResponse missingRes = new MockHttpServletResponse();
            FilterChain missingChain = mock(FilterChain.class);
            filter.doFilter(missingReq, missingRes, missingChain);
            assertThat(missingRes.getStatus()).as("missing key for %s", path).isEqualTo(401);
            assertThat(missingRes.getContentAsString()).contains("GATEWAY_AUTH_REQUIRED");
            assertThat(missingRes.getContentAsString()).doesNotContain("TRV-2027-12345", SECRET, "usr-alice");
            verify(missingChain, never()).doFilter(missingReq, missingRes);

            MockHttpServletRequest invalidReq = new MockHttpServletRequest("GET", path);
            invalidReq.addHeader(InternalGatewayAuthFilter.HEADER_NAME, "wrong-secret");
            MockHttpServletResponse invalidRes = new MockHttpServletResponse();
            FilterChain invalidChain = mock(FilterChain.class);
            filter.doFilter(invalidReq, invalidRes, invalidChain);
            assertThat(invalidRes.getStatus()).as("invalid key for %s", path).isEqualTo(401);
            assertThat(invalidRes.getContentAsString()).contains("GATEWAY_AUTH_INVALID");
            assertThat(invalidRes.getContentAsString()).doesNotContain("TRV-2027-12345", SECRET, "usr-alice");
            verify(invalidChain, never()).doFilter(invalidReq, invalidRes);
        }
    }

    @Test
    void allowsValidGatewayKey() throws Exception {
        InternalGatewayAuthFilter filter = new InternalGatewayAuthFilter(SECRET, true);
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/java/bookings");
        req.addHeader(InternalGatewayAuthFilter.HEADER_NAME, SECRET);
        MockHttpServletResponse res = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);
        filter.doFilter(req, res, chain);
        verify(chain).doFilter(req, res);
    }

    @Test
    void allowsValidGatewayKeyOnEncodedPath() throws Exception {
        InternalGatewayAuthFilter filter = new InternalGatewayAuthFilter(SECRET, true);
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/%61pi/java/bookings/TRV-2027-12345");
        req.addHeader(InternalGatewayAuthFilter.HEADER_NAME, SECRET);
        MockHttpServletResponse res = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);
        filter.doFilter(req, res, chain);
        verify(chain).doFilter(req, res);
    }

    @Test
    void failsClosedWhenSecretMissingAndRequired() throws Exception {
        InternalGatewayAuthFilter filter = new InternalGatewayAuthFilter("", true);
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/java/bookings/TRV-2027-12345");
        MockHttpServletResponse res = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);
        filter.doFilter(req, res, chain);
        assertThat(res.getStatus()).isEqualTo(503);
        assertThat(res.getContentAsString()).contains("GATEWAY_AUTH_NOT_CONFIGURED");
        verify(chain, never()).doFilter(req, res);
    }
}
