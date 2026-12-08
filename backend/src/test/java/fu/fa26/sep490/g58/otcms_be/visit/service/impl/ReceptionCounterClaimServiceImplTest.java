package fu.fa26.sep490.g58.otcms_be.visit.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffRoomAssignmentQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.model.VisitRoom;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterClaimDtos.ActiveClaim;
import fu.fa26.sep490.g58.otcms_be.visit.service.ManageVisitRoomService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ReceptionCounterClaimServiceImplTest {
    private static final UUID COUNTER_1 = UUID.randomUUID();
    private static final UUID COUNTER_2 = UUID.randomUUID();
    private static final UUID REC_1_ID = UUID.randomUUID();
    private static final UUID REC_2_ID = UUID.randomUUID();

    private ManageVisitRoomService rooms;
    private StaffRoomAssignmentQueryService roomAssignments;
    private AppointmentBookingProperties booking;
    private AtomicReference<Instant> now;
    private ReceptionCounterClaimServiceImpl service;

    @BeforeEach
    void setUp() {
        rooms = mock(ManageVisitRoomService.class);
        roomAssignments = mock(StaffRoomAssignmentQueryService.class);
        booking = mock(AppointmentBookingProperties.class);
        when(booking.clinicTimeZone()).thenReturn(ZoneOffset.UTC);
        now = new AtomicReference<>(Instant.parse("2026-12-07T02:00:00Z"));
        Clock clock = new Clock() {
            @Override
            public java.time.ZoneId getZone() {
                return ZoneOffset.UTC;
            }

            @Override
            public Clock withZone(java.time.ZoneId zone) {
                return this;
            }

            @Override
            public Instant instant() {
                return now.get();
            }
        };

        when(rooms.listAll()).thenReturn(List.of(
                new VisitRoom(COUNTER_1, "QUAY-01", "Quầy lễ tân 01", "RECEPTION", "", List.of(), List.of(), true, Instant.EPOCH, Instant.EPOCH),
                new VisitRoom(COUNTER_2, "QUAY-02", "Quầy lễ tân 02", "RECEPTION", "", List.of(), List.of(), true, Instant.EPOCH, Instant.EPOCH)));
        when(roomAssignments.assignedRoomIdsInWindow(eq(REC_1_ID), any(), any())).thenReturn(Set.of(COUNTER_1));
        when(roomAssignments.assignedRoomIdsInWindow(eq(REC_2_ID), any(), any())).thenReturn(Set.of(COUNTER_2));
        when(roomAssignments.hasActiveReceptionShift(any(), any())).thenReturn(true);

        service = new ReceptionCounterClaimServiceImpl(rooms, roomAssignments, booking, clock);
    }

    @Test
    void concurrentCallNextAssignsDistinctAppointmentsToTwoReceptionists() throws Exception {
        UUID aptB1 = UUID.randomUUID();
        UUID aptB2 = UUID.randomUUID();
        AuthenticatedAccount rec1 = receptionist(REC_1_ID);
        AuthenticatedAccount rec2 = receptionist(REC_2_ID);

        try (var pool = Executors.newFixedThreadPool(2)) {
            CountDownLatch ready = new CountDownLatch(2);
            CountDownLatch start = new CountDownLatch(1);

            Future<Optional<ActiveClaim>> f1 = pool.submit(() -> {
                ready.countDown();
                start.await();
                return service.claimNext(rec1, List.of(aptB1, aptB2));
            });
            Future<Optional<ActiveClaim>> f2 = pool.submit(() -> {
                ready.countDown();
                start.await();
                return service.claimNext(rec2, List.of(aptB1, aptB2));
            });

            ready.await();
            start.countDown();

            ActiveClaim claim1 = f1.get().orElseThrow();
            ActiveClaim claim2 = f2.get().orElseThrow();

            assertThat(claim1.appointmentId()).isNotEqualTo(claim2.appointmentId());
            assertThat(Set.of(claim1.appointmentId(), claim2.appointmentId()))
                    .containsExactlyInAnyOrder(aptB1, aptB2);
        }
    }

    @Test
    void claimSpecificRejectsAnotherReceptionistUntilReleasedOrExpired() {
        UUID apt = UUID.randomUUID();
        AuthenticatedAccount rec1 = receptionist(REC_1_ID);
        AuthenticatedAccount rec2 = receptionist(REC_2_ID);

        var first = service.claimSpecific(rec1, apt);
        assertThat(first.claimed()).isTrue();
        assertThat(first.claim().holderLabel()).isEqualTo("Quầy lễ tân 01");

        var conflict = service.claimSpecific(rec2, apt);
        assertThat(conflict.claimed()).isFalse();
        assertThat(conflict.conflictMessage()).contains("Quầy lễ tân 01");

        now.set(now.get().plus(Duration.ofMinutes(6)));
        var afterExpiry = service.claimSpecific(rec2, apt);
        assertThat(afterExpiry.claimed()).isTrue();
        assertThat(afterExpiry.claim().claimedByAccountId()).isEqualTo(REC_2_ID);

        service.release(rec2, apt);
        assertThat(service.getState(rec1).claims()).isEmpty();
    }

    @Test
    void getStateReturnsAssignedCounterLabelAndCurrentAccountId() {
        var state = service.getState(receptionist(REC_1_ID));
        assertThat(state.currentAccountId()).isEqualTo(REC_1_ID);
        assertThat(state.assignedCounterLabel()).isEqualTo("Quầy lễ tân 01");
        assertThat(state.onActiveShift()).isTrue();
    }

    @Test
    void getStateHidesCounterAndClaimsWhenOffShift() {
        UUID apt = UUID.randomUUID();
        service.claimSpecific(receptionist(REC_2_ID), apt);
        when(roomAssignments.hasActiveReceptionShift(eq(REC_1_ID), any())).thenReturn(false);

        var state = service.getState(receptionist(REC_1_ID));
        assertThat(state.onActiveShift()).isFalse();
        assertThat(state.assignedCounterLabel()).isNull();
        assertThat(state.claims()).isEmpty();
    }

    @Test
    void activeCounterLabelsReturnsHolderLabelsOnlyForUnexpiredClaims() {
        UUID apt1 = UUID.randomUUID();
        UUID apt2 = UUID.randomUUID();
        service.claimSpecific(receptionist(REC_1_ID), apt1);

        var active = service.activeCounterLabels(List.of(apt1, apt2));
        assertThat(active).containsEntry(apt1, "Quầy lễ tân 01").doesNotContainKey(apt2);

        now.set(now.get().plus(Duration.ofMinutes(6)));
        assertThat(service.activeCounterLabels(List.of(apt1))).isEmpty();
    }

    private static AuthenticatedAccount receptionist(UUID id) {
        return new AuthenticatedAccount(id, AccountRole.RECEPTIONIST, UUID.randomUUID());
    }
}
