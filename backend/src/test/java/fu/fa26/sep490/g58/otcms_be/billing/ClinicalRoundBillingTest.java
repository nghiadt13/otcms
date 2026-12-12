package fu.fa26.sep490.g58.otcms_be.billing;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import fu.fa26.sep490.g58.otcms_be.billing.exception.BillingException;
import fu.fa26.sep490.g58.otcms_be.billing.integration.ClinicalRoundBillingPort;
import fu.fa26.sep490.g58.otcms_be.billing.integration.VisitFeeSettlementPort;
import fu.fa26.sep490.g58.otcms_be.billing.mapper.BillingMapper;
import fu.fa26.sep490.g58.otcms_be.billing.model.*;
import fu.fa26.sep490.g58.otcms_be.billing.model.entity.*;
import fu.fa26.sep490.g58.otcms_be.billing.model.dto.request.CounterPaymentRequest;
import fu.fa26.sep490.g58.otcms_be.billing.repository.*;
import fu.fa26.sep490.g58.otcms_be.billing.service.*;
import fu.fa26.sep490.g58.otcms_be.billing.service.impl.*;
import fu.fa26.sep490.g58.otcms_be.common.security.*;
import fu.fa26.sep490.g58.otcms_be.idempotency.model.dto.IdempotencyReplay;
import fu.fa26.sep490.g58.otcms_be.idempotency.model.IdempotencyScope;
import fu.fa26.sep490.g58.otcms_be.idempotency.service.IdempotencyService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentBillingSourceService;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitBillingSourceService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.ClinicServiceBookingQueryService;
import fu.fa26.sep490.g58.otcms_be.patient.service.AuthorizePatientBillingProfileService;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import fu.fa26.sep490.g58.otcms_be.clinical.integration.billing.ClinicalRoundBillingAdapter;
import fu.fa26.sep490.g58.otcms_be.clinical.model.ClinicalServiceType;
import fu.fa26.sep490.g58.otcms_be.clinical.model.ServiceOrderPaymentStatus;
import fu.fa26.sep490.g58.otcms_be.clinical.model.entity.ServiceOrderJpaEntity;
import fu.fa26.sep490.g58.otcms_be.clinical.repository.ClinicalOrderingRoundRepository;
import fu.fa26.sep490.g58.otcms_be.clinical.repository.ServiceOrderRepository;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;

class ClinicalRoundBillingTest {
    final InvoiceRepository invoices = mock(InvoiceRepository.class);
    final InvoiceItemRepository items = mock(InvoiceItemRepository.class);
    final PaymentAttemptRepository attempts = mock(PaymentAttemptRepository.class);
    final fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter audit = mock(fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter.class);
    final ClinicalRoundBillingPort clinical = mock(ClinicalRoundBillingPort.class);
    final VisitBillingSourceService visits = mock(VisitBillingSourceService.class);
    final ClinicServiceBookingQueryService catalog = mock(ClinicServiceBookingQueryService.class);
    final AuthorizePatientBillingProfileService authorization = mock(AuthorizePatientBillingProfileService.class);
    final PaymentGateway gateway = mock(PaymentGateway.class);
    final PlatformTransactionManager tx = mock(PlatformTransactionManager.class);
    final UUID roundId = UUID.randomUUID(), visitId = UUID.randomUUID(), patient = UUID.randomUUID(), serviceId = UUID.randomUUID();
    final AuthenticatedAccount receptionist = new AuthenticatedAccount(UUID.randomUUID(), AccountRole.RECEPTIONIST, UUID.randomUUID());
    final Clock clock = Clock.fixed(Instant.parse("2026-11-06T12:00:00Z"), ZoneOffset.UTC);
    final Map<UUID, InvoiceJpaEntity> invoiceRows = new HashMap<>();
    final Map<UUID, List<InvoiceItemJpaEntity>> itemRows = new HashMap<>();
    final Map<UUID, PaymentAttemptJpaEntity> paymentRows = new HashMap<>();
    final IdempotencyService idempotency = mock(IdempotencyService.class);
    final Map<String, IdempotencyReplay> idempotencyRows = new HashMap<>();
    final AppointmentBillingSourceService appointmentSources = mock(AppointmentBillingSourceService.class);
    InvoiceService invoiceService; PaymentService paymentService;
    InvoiceSettlementSupport settlementSupport(ClinicalRoundBillingPort clinicalPort) {
        // lockInvoiceFresh reads the invoice through EntityManager.find then refresh(PESSIMISTIC_WRITE); serve the
        // in-memory rows from find, refresh stays a no-op on the mock.
        var entityManager = mock(jakarta.persistence.EntityManager.class);
        when(entityManager.find(eq(InvoiceJpaEntity.class), any())).thenAnswer(call -> invoiceRows.get(call.getArgument(1)));
        return new InvoiceSettlementSupport(invoices, items, attempts, clinicalPort, appointmentSources,
                mock(VisitFeeSettlementPort.class), entityManager,
                mock(org.springframework.context.ApplicationEventPublisher.class));
    }
    @BeforeEach void setup() {
        when(tx.getTransaction(any())).thenAnswer(call -> new SimpleTransactionStatus());
        when(gateway.provider()).thenReturn("PAYOS");
        var support = settlementSupport(clinical);
        invoiceService = new InvoiceServiceImpl(invoices, items, attempts, mock(AppointmentBillingSourceService.class),
                visits, catalog, authorization, new BillingMapper(), tx, clock, clinical);
        paymentService = new PaymentServiceImpl(invoices, attempts, audit, new PaymentGatewayRegistry(List.of(gateway)),
                authorization, new BillingMapper(), tx, clock, support, idempotency, items, invoiceService);
        when(clinical.requirePayableRound(roundId)).thenReturn(new ClinicalRoundBillingPort.ClinicalRoundBillingSource(roundId, visitId, patient,
                List.of(new ClinicalRoundBillingPort.PayableOrder(UUID.randomUUID(), serviceId, "Snapshot X-ray", new BigDecimal("150000")),
                        new ClinicalRoundBillingPort.PayableOrder(UUID.randomUUID(), serviceId, "Snapshot MRI", new BigDecimal("350000")))));
        when(invoices.findFirstByClinicalOrderingRoundId(roundId)).thenAnswer(call -> invoiceRows.values().stream().findFirst());
        when(invoices.saveAndFlush(any())).thenAnswer(call -> { InvoiceJpaEntity row = call.getArgument(0); invoiceRows.put(row.getId(), row); return row; });
        when(invoices.findById(any())).thenAnswer(call -> Optional.ofNullable(invoiceRows.get(call.getArgument(0))));
        when(invoices.findByIdForUpdate(any())).thenAnswer(call -> Optional.ofNullable(invoiceRows.get(call.getArgument(0))));
        when(items.saveAll(any())).thenAnswer(call -> { List<InvoiceItemJpaEntity> rows = call.getArgument(0); itemRows.put(rows.getFirst().getInvoiceId(), rows); return rows; });
        when(items.findAllByInvoiceIdOrderByLineNumber(any())).thenAnswer(call -> itemRows.getOrDefault(call.getArgument(0), List.of()));
        when(items.lockAllByInvoice(any())).thenAnswer(call -> itemRows.getOrDefault(call.getArgument(0), List.of()));
        when(items.findAllByPaymentAttemptIdOrderByInvoiceIdAscLineNumberAsc(any())).thenAnswer(call -> itemRows.values().stream()
                .flatMap(List::stream).filter(item -> Objects.equals(item.getPaymentAttemptId(), call.getArgument(0))).toList());
        when(attempts.findAllById(any())).thenAnswer(call -> {
            Set<UUID> ids = new HashSet<>(); ((Iterable<UUID>) call.getArgument(0)).forEach(ids::add);
            return paymentRows.values().stream().filter(row -> ids.contains(row.getId())).toList();
        });
        when(attempts.saveAndFlush(any())).thenAnswer(call -> { PaymentAttemptJpaEntity row = call.getArgument(0); paymentRows.put(row.getId(), row); return row; });
        when(attempts.save(any())).thenAnswer(call -> call.getArgument(0));
        when(attempts.findById(any())).thenAnswer(call -> Optional.ofNullable(paymentRows.get(call.getArgument(0))));
        when(attempts.findFirstByProviderOrderCode(anyLong())).thenAnswer(call -> paymentRows.values().stream().filter(row -> Objects.equals(row.getProviderOrderCode(), call.getArgument(0))).findFirst());
        // In-memory idempotency_records: one row per scope + owner + key; the first writer wins (record returns false after that).
        when(idempotency.find(eq(IdempotencyScope.PAYMENT_ATTEMPT), any(), any())).thenAnswer(call ->
                Optional.ofNullable(idempotencyRows.get(call.getArgument(1) + "|" + call.getArgument(2))));
        when(idempotency.record(eq(IdempotencyScope.PAYMENT_ATTEMPT), any(), any(), any(), any())).thenAnswer(call ->
                idempotencyRows.putIfAbsent(call.getArgument(1) + "|" + call.getArgument(2),
                        new IdempotencyReplay(call.getArgument(3), call.getArgument(4), clock.instant())) == null);
        // Mirrors sumRegularByInvoiceAndStatus: only single-invoice (INVOICE scope) confirmed attempts count against the paid items.
        when(attempts.sumRegularByInvoiceAndStatus(any(), eq(PaymentAttemptStatus.CONFIRMED))).thenAnswer(call -> paymentRows.values().stream()
                .filter(row -> row.getInvoiceId().equals(call.getArgument(0)) && row.getStatus() == PaymentAttemptStatus.CONFIRMED
                        && row.getAllocationScope() == PaymentAllocationScope.INVOICE)
                .map(PaymentAttemptJpaEntity::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add));
    }
    @Test void receptionCreatesSnapshotInvoiceWithoutRequiringClosedVisitOrCatalogAndReusesIt() {
        var invoice = invoiceService.createForClinicalRound(roundId, receptionist);
        assertEquals(patient, invoice.patientProfileId()); assertNull(invoice.visitId()); assertNull(invoice.appointmentId());
        assertEquals("CLINICAL_ROUND", invoice.sourceType()); assertEquals(roundId, invoice.clinicalOrderingRoundId());
        assertEquals(0, new BigDecimal("500000").compareTo(invoice.totalAmount()));
        assertEquals(2, invoice.items().size()); assertTrue(invoice.items().stream().allMatch(item -> item.quantity() == 1));
        assertEquals("Snapshot X-ray", invoice.items().getFirst().description());
        var sourceOrders = clinical.requirePayableRound(roundId).orders();
        var persistedItems = itemRows.get(invoice.id());
        assertEquals(sourceOrders.stream().map(ClinicalRoundBillingPort.PayableOrder::orderId).toList(),
                persistedItems.stream().map(InvoiceItemJpaEntity::getServiceOrderId).toList());
        assertNotEquals(persistedItems.get(0).getId(), persistedItems.get(1).getId());
        assertEquals(invoice.id(), invoiceService.createForClinicalRound(roundId, receptionist).id());
        verifyNoInteractions(visits, catalog); verify(invoices, times(1)).saveAndFlush(any());
    }
    @Test void everyNonReceptionistRoleIsDeniedBeforeReadingClinicalSource() {
        for (var role : AccountRole.values()) if (role != AccountRole.RECEPTIONIST)
            assertThrows(BillingException.class, () -> invoiceService.createForClinicalRound(roundId, new AuthenticatedAccount(UUID.randomUUID(), role, UUID.randomUUID())));
        verifyNoInteractions(clinical);
    }
    @Test void partialCounterPaymentLeavesOrdersPendingAndFullPaymentPropagatesOnlyOnceAcrossRetry() {
        UUID id = invoiceService.createForClinicalRound(roundId, receptionist).id();
        paymentService.recordCounterPayment(id, new CounterPaymentRequest(List.of(itemRows.get(id).get(0).getId()), "CASH"), receptionist, "partial");
        assertEquals(InvoiceStatus.OPEN, invoiceRows.get(id).getStatus()); verify(clinical, never()).markRoundPaid(any());
        var full = paymentService.recordCounterPayment(id, new CounterPaymentRequest(List.of(itemRows.get(id).get(1).getId()), "CASH"), receptionist, "remaining");
        assertEquals(InvoiceStatus.PAID, invoiceRows.get(id).getStatus());
        assertEquals(full.id(), paymentService.recordCounterPayment(id, new CounterPaymentRequest(List.of(itemRows.get(id).get(1).getId()), "CASH"), receptionist, "remaining").id());
        verify(clinical, times(1)).markRoundPaid(roundId);
    }
    @Test void sameIdempotencyKeyForAnotherRequestIsRefusedWithoutASecondPayment() {
        UUID id = invoiceService.createForClinicalRound(roundId, receptionist).id();
        paymentService.recordCounterPayment(id, new CounterPaymentRequest(List.of(itemRows.get(id).get(0).getId()), "CASH"), receptionist, "reused");
        var conflict = assertThrows(BillingException.class, () -> paymentService.recordCounterPayment(id,
                new CounterPaymentRequest(List.of(itemRows.get(id).get(1).getId()), "CASH"), receptionist, "reused"));
        assertEquals("IDEMPOTENCY_CONFLICT", conflict.code());
        assertEquals(1, paymentRows.size());
    }
    PaymentAttemptJpaEntity online(UUID invoiceId) {
        var row = PaymentAttemptJpaEntity.pendingOnline(UUID.randomUUID(), invoiceId, new BigDecimal("500000"), receptionist.accountId(), 123L);
        itemRows.getOrDefault(invoiceId, List.of()).forEach(item -> item.setPaymentAttemptId(row.getId()));
        paymentRows.put(row.getId(), row); return row;
    }
    @Test void successfulGatewaySettlementMarksRoundPaidAndRepeatedEventDoesNotRepeatSettlement() {
        UUID id = invoiceService.createForClinicalRound(roundId, receptionist).id(); online(id);
        var event = new PaymentGateway.VerifiedGatewayEvent("PAYOS", 123L, 500000L, "VND", null, "transaction", "00", true);
        paymentService.handleVerifiedGatewayEvent(event); paymentService.handleVerifiedGatewayEvent(event);
        assertEquals(InvoiceStatus.PAID, invoiceRows.get(id).getStatus()); verify(clinical, times(1)).markRoundPaid(roundId);
    }
    @Test void successfulReconciliationUsesSameSettlementPath() {
        UUID id = invoiceService.createForClinicalRound(roundId, receptionist).id(); var payment = online(id);
        when(gateway.query(123L)).thenReturn(new PaymentGateway.GatewayPaymentStatus("PAID", 123L, 500000L, 500000L, null, "transaction", "VND"));
        paymentService.reconcile(payment.getId(), receptionist); paymentService.reconcile(payment.getId(), receptionist);
        assertEquals(InvoiceStatus.PAID, invoiceRows.get(id).getStatus()); verify(clinical, times(1)).markRoundPaid(roundId);
    }
    @Test void receptionCancelsUnpaidPatientCheckoutAtPayOsSoTheFeeCanBeCollectedAtTheCounter() {
        UUID id = invoiceService.createForClinicalRound(roundId, receptionist).id(); var payment = online(id);
        when(gateway.query(123L)).thenReturn(new PaymentGateway.GatewayPaymentStatus("PENDING", 123L, 500000L, 0L, null, null, "VND"));
        when(gateway.cancel(123L)).thenReturn(new PaymentGateway.GatewayPaymentStatus("CANCELLED", 123L, 500000L, 0L, null, null, "VND"));
        var result = paymentService.cancelOnlineAttemptForCounter(payment.getId(), receptionist);
        assertEquals("CANCELLED", result.status());
        assertEquals(PaymentAttemptStatus.CANCELLED, paymentRows.get(payment.getId()).getStatus());
        assertEquals(InvoiceStatus.OPEN, invoiceRows.get(id).getStatus());
        verify(audit).record(argThat(entry -> "ONLINE_ATTEMPT_CANCELLED_AT_COUNTER".equals(entry.action())
                && payment.getId().equals(entry.entityId()) && receptionist.accountId().equals(entry.actorAccountId())));
    }
    @Test void receptionCancellingACheckoutThePatientAlreadyPaidRecordsThePaymentInstead() {
        UUID id = invoiceService.createForClinicalRound(roundId, receptionist).id(); var payment = online(id);
        when(gateway.query(123L)).thenReturn(new PaymentGateway.GatewayPaymentStatus("PAID", 123L, 500000L, 500000L, null, "transaction", "VND"));
        paymentService.cancelOnlineAttemptForCounter(payment.getId(), receptionist);
        assertEquals(InvoiceStatus.PAID, invoiceRows.get(id).getStatus());
        verify(gateway, never()).cancel(anyLong());
    }
    @Test void patientCancellingOnPayOsReleasesTheirCheckoutAtTheProvider() {
        UUID id = invoiceService.createForClinicalRound(roundId, receptionist).id(); var payment = online(id);
        var patientActor = new AuthenticatedAccount(UUID.randomUUID(), AccountRole.PATIENT, UUID.randomUUID());
        when(gateway.query(123L)).thenReturn(new PaymentGateway.GatewayPaymentStatus("PENDING", 123L, 500000L, 0L, null, null, "VND"));
        when(gateway.cancel(123L)).thenReturn(new PaymentGateway.GatewayPaymentStatus("CANCELLED", 123L, 500000L, 0L, null, null, "VND"));
        var result = paymentService.cancelOnlineAttemptForCounter(payment.getId(), patientActor);
        assertEquals("CANCELLED", result.status());
        assertEquals(InvoiceStatus.OPEN, invoiceRows.get(id).getStatus());
        verify(audit).record(argThat(entry -> "ONLINE_ATTEMPT_CANCELLED_BY_PATIENT".equals(entry.action())));
    }
    @Test void onlyReceptionOrThePatientMayCancelAPatientCheckout() {
        UUID id = invoiceService.createForClinicalRound(roundId, receptionist).id(); var payment = online(id);
        for (var role : AccountRole.values()) if (role != AccountRole.RECEPTIONIST && role != AccountRole.PATIENT)
            assertThrows(BillingException.class, () -> paymentService.cancelOnlineAttemptForCounter(payment.getId(),
                    new AuthenticatedAccount(UUID.randomUUID(), role, UUID.randomUUID())));
        verify(gateway, never()).query(anyLong()); verify(gateway, never()).cancel(anyLong());
    }
    /** Persistence probe distinguishes managed mutations from writes flushed by the owning service. */
    private final class ClinicalSettlementOwner {
        final ServiceOrderRepository orders = mock(ServiceOrderRepository.class);
        final ClinicalOrderingRoundRepository rounds = mock(ClinicalOrderingRoundRepository.class);
        final CoordinationGuardService guard = mock(CoordinationGuardService.class);
        final ServiceOrderJpaEntity first = order("FIRST", "150000");
        final ServiceOrderJpaEntity second = order("SECOND", "350000");
        final ServiceOrderJpaEntity cancelled = order("CANCELLED", "990000");
        final List<ServiceOrderJpaEntity> rows = List.of(first, second, cancelled);
        final Map<UUID, ServiceOrderPaymentStatus> flushedPayments = new HashMap<>();
        final ClinicalRoundBillingAdapter adapter = new ClinicalRoundBillingAdapter(orders, rounds, guard, clock);

        ClinicalSettlementOwner() {
            cancelled.cancel("Declined", clock.instant());
            rows.forEach(row -> flushedPayments.put(row.getId(), row.getPaymentStatus()));
            when(rounds.existsById(roundId)).thenReturn(true);
            when(orders.findByOrderingRoundId(roundId)).thenReturn(rows);
            when(orders.saveAllAndFlush(anyList())).thenAnswer(call -> {
                List<ServiceOrderJpaEntity> submitted = call.getArgument(0);
                submitted.forEach(row -> flushedPayments.put(row.getId(), row.getPaymentStatus()));
                return submitted;
            });
            paymentService = new PaymentServiceImpl(invoices, attempts, audit, new PaymentGatewayRegistry(List.of(gateway)),
                    authorization, new BillingMapper(), tx, clock, settlementSupport(adapter), idempotency, items, invoiceService);
        }
        ServiceOrderJpaEntity order(String code, String price) {
            return new ServiceOrderJpaEntity(code, roundId, visitId, patient, serviceId, "Snapshot " + code,
                    ClinicalServiceType.IMAGING, UUID.randomUUID(), "Reason", "KNEE", null, new BigDecimal(price),
                    clock.instant().minusSeconds(60));
        }
        void assertPaidWasPersisted() {
            assertEquals(ServiceOrderPaymentStatus.PAID, flushedPayments.get(first.getId()));
            assertEquals(ServiceOrderPaymentStatus.PAID, flushedPayments.get(second.getId()));
            assertEquals(ServiceOrderPaymentStatus.PENDING_PAYMENT, flushedPayments.get(cancelled.getId()));
            assertEquals(ServiceOrderPaymentStatus.PENDING_PAYMENT, cancelled.getPaymentStatus());
            verify(orders).findByOrderingRoundId(roundId);
            verify(orders).saveAllAndFlush(List.of(first, second));
            verify(orders, never()).saveAll(any());
        }
    }

    @Test void fullCounterSettlementFlushesEffectiveClinicalOrdersBeforeReturning() {
        UUID id = invoiceService.createForClinicalRound(roundId, receptionist).id();
        var owner = new ClinicalSettlementOwner();
        assertTrue(owner.rows.stream().allMatch(row -> row.getPaymentStatus() == ServiceOrderPaymentStatus.PENDING_PAYMENT));
        assertEquals(roundId, invoiceRows.get(id).getClinicalOrderingRoundId());
        paymentService.recordCounterPayment(id, new CounterPaymentRequest(List.of(itemRows.get(id).get(0).getId()), "CASH"), receptionist, "partial-owner");
        assertEquals(InvoiceStatus.OPEN, invoiceRows.get(id).getStatus());
        verifyNoInteractions(owner.orders, owner.guard);
        assertTrue(owner.flushedPayments.values().stream().allMatch(status -> status == ServiceOrderPaymentStatus.PENDING_PAYMENT));
        paymentService.recordCounterPayment(id, new CounterPaymentRequest(List.of(itemRows.get(id).get(1).getId()), "CASH"), receptionist, "full-owner");
        assertEquals(InvoiceStatus.PAID, invoiceRows.get(id).getStatus());
        owner.assertPaidWasPersisted();
    }

    @Test void verifiedWebhookFlushesThroughRealClinicalSettlementOwner() {
        UUID id = invoiceService.createForClinicalRound(roundId, receptionist).id(); online(id);
        var owner = new ClinicalSettlementOwner();
        var event = new PaymentGateway.VerifiedGatewayEvent("PAYOS", 123L, 500000L, "VND", null, "transaction", "00", true);
        paymentService.handleVerifiedGatewayEvent(event);
        paymentService.handleVerifiedGatewayEvent(event);
        assertEquals(InvoiceStatus.PAID, invoiceRows.get(id).getStatus());
        owner.assertPaidWasPersisted();
    }

    @Test void reconciliationFlushesThroughRealClinicalSettlementOwner() {
        UUID id = invoiceService.createForClinicalRound(roundId, receptionist).id(); var payment = online(id);
        var owner = new ClinicalSettlementOwner();
        when(gateway.query(123L)).thenReturn(new PaymentGateway.GatewayPaymentStatus("PAID", 123L, 500000L, 500000L, null, "transaction", "VND"));
        paymentService.reconcile(payment.getId(), receptionist);
        paymentService.reconcile(payment.getId(), receptionist);
        assertEquals(InvoiceStatus.PAID, invoiceRows.get(id).getStatus());
        owner.assertPaidWasPersisted();
    }

    @Test void repeatedOwnerPropagationKeepsPaidAndCancelledStateAndTimestampsUnchanged() {
        var owner = new ClinicalSettlementOwner();
        owner.adapter.markRoundPaid(roundId);
        Instant updated = owner.first.getUpdatedAt();
        Instant cancelledUpdated = owner.cancelled.getUpdatedAt();
        new ClinicalRoundBillingAdapter(owner.orders, owner.rounds, owner.guard, Clock.offset(clock, Duration.ofMinutes(1)))
                .markRoundPaid(roundId);
        assertEquals(updated, owner.first.getUpdatedAt());
        assertEquals(cancelledUpdated, owner.cancelled.getUpdatedAt());
        assertEquals(ServiceOrderPaymentStatus.PAID, owner.flushedPayments.get(owner.first.getId()));
        assertEquals(ServiceOrderPaymentStatus.PAID, owner.flushedPayments.get(owner.second.getId()));
        assertEquals(ServiceOrderPaymentStatus.PENDING_PAYMENT, owner.flushedPayments.get(owner.cancelled.getId()));
        verify(owner.orders, times(2)).saveAllAndFlush(List.of(owner.first, owner.second));
    }

    @ParameterizedTest
    @CsvSource({"VISIT,COUNTER", "APPOINTMENT,COUNTER", "VISIT,WEBHOOK", "APPOINTMENT,WEBHOOK", "VISIT,RECONCILE", "APPOINTMENT,RECONCILE"})
    void otherInvoiceSourcesNeverPropagateClinicalPayment(String source, String channel) {
        UUID id = UUID.randomUUID();
        var invoice = "VISIT".equals(source)
                ? InvoiceJpaEntity.visit(id, "VISIT-TEST", patient, visitId, receptionist.accountId(), "hash")
                : InvoiceJpaEntity.appointment(id, "APPOINTMENT-TEST", patient, UUID.randomUUID(), receptionist.accountId(), "hash");
        invoiceRows.put(id, invoice);
        // An online payment for an appointment invoice checks the appointment is still on.
        when(appointmentSources.requireSource(any())).thenReturn(new AppointmentBillingSourceService.BillingSource(
                UUID.randomUUID(), patient, serviceId, "CONFIRMED", "Snapshot", new BigDecimal("500000")));
        itemRows.put(id, List.of(new InvoiceItemJpaEntity(id, 1, serviceId, "Snapshot", 1, new BigDecimal("500000"))));
        if ("COUNTER".equals(channel)) {
            paymentService.recordCounterPayment(id, new CounterPaymentRequest(List.of(itemRows.get(id).getFirst().getId()), "CASH"), receptionist, "other-full");
        } else {
            var payment = online(id);
            if ("WEBHOOK".equals(channel)) {
                paymentService.handleVerifiedGatewayEvent(new PaymentGateway.VerifiedGatewayEvent("PAYOS", 123L, 500000L, "VND", null, "transaction", "00", true));
            } else {
                when(gateway.query(123L)).thenReturn(new PaymentGateway.GatewayPaymentStatus("PAID", 123L, 500000L, 500000L, null, "transaction", "VND"));
                paymentService.reconcile(payment.getId(), receptionist);
            }
        }
        assertEquals(InvoiceStatus.PAID, invoice.getStatus());
        assertNull(invoice.getClinicalOrderingRoundId());
        verify(clinical, never()).markRoundPaid(any());
    }

}
