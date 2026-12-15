package fu.fa26.sep490.g58.otcms_be.billing;

import fu.fa26.sep490.g58.otcms_be.auth.service.EmailDeliveryService;
import fu.fa26.sep490.g58.otcms_be.billing.event.ServiceOrderPaidEvent;
import fu.fa26.sep490.g58.otcms_be.billing.exception.BillingException;
import fu.fa26.sep490.g58.otcms_be.billing.model.PaymentChannel;
import fu.fa26.sep490.g58.otcms_be.billing.model.dto.request.CounterPaymentRequest;
import fu.fa26.sep490.g58.otcms_be.billing.model.dto.request.PaymentAttemptRequest;
import fu.fa26.sep490.g58.otcms_be.billing.service.BillingQueryService;
import fu.fa26.sep490.g58.otcms_be.billing.service.BillingRefundService;
import fu.fa26.sep490.g58.otcms_be.billing.service.PaymentGateway;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import java.sql.Timestamp;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Manual refund workflow, the paid-service-order query and its event, on real Postgres. */
@RecordApplicationEvents
class BillingRefundPostgresTest extends HoldBillingTestSupport {
    @Autowired BillingRefundService refunds;
    @Autowired BillingQueryService billingQuery;
    @Autowired ApplicationEvents events;
    @MockitoBean EmailDeliveryService emailDelivery;
    private UUID phase7AdminRecipient;
    private UUID phase7OwnerRecipient;
    private UUID receptionistProfileId;
    private UUID receptionistRoomId;

    private final UUID visitId = UUID.randomUUID();
    private final UUID orderId = UUID.randomUUID();
    // doctorAccountId is a real account row (FK of refunded_by_account_id); only the role makes it an admin here.
    private AuthenticatedAccount admin() { return new AuthenticatedAccount(doctorAccountId, AccountRole.ADMIN, UUID.randomUUID()); }
    private AuthenticatedAccount doctor() { return new AuthenticatedAccount(doctorAccountId, AccountRole.DOCTOR, UUID.randomUUID()); }

    private UUID paidFeeItem() {
        var invoice = invoiceFor(appointment("CONFIRMED", null));
        UUID item = invoice.items().getFirst().id();
        payments.recordCounterPayment(invoice.id(), new CounterPaymentRequest(List.of(item), "CASH"), receptionist,
                "refund-" + UUID.randomUUID());
        return item;
    }

    private String refundStatus(UUID itemId) {
        return jdbc.queryForObject("select refund_status from invoice_items where id = ?", String.class, itemId);
    }

    private UUID invoiceOf(UUID itemId) {
        return jdbc.queryForObject("select invoice_id from invoice_items where id = ?", UUID.class, itemId);
    }

    @AfterEach
    void removeOrderFixture() {
        jdbc.update("delete from notifications where recipient_account_id in (?, ?, ?)",
                patientAccountId, receptionistAccountId, doctorAccountId);
        if (receptionistProfileId != null) {
            jdbc.update("delete from work_shifts where staff_profile_id = ?", receptionistProfileId);
            jdbc.update("delete from staff_profiles where id = ?", receptionistProfileId);
            receptionistProfileId = null;
        }
        if (receptionistRoomId != null) {
            jdbc.update("delete from rooms where id = ?", receptionistRoomId);
            receptionistRoomId = null;
        }
        if (phase7AdminRecipient != null || phase7OwnerRecipient != null) {
            jdbc.update("delete from notifications where recipient_account_id in (?, ?)",
                    phase7AdminRecipient, phase7OwnerRecipient);
            jdbc.update("delete from accounts where id in (?, ?)", phase7AdminRecipient, phase7OwnerRecipient);
        }
        jdbc.update("update invoice_items set service_order_id = null where service_order_id = ?", orderId);
        jdbc.update("delete from service_orders where id = ?", orderId);
        jdbc.update("delete from service_order_rounds where visit_id = ?", visitId);
        jdbc.update("delete from visits where id = ?", visitId);
    }

    private static RequestPostProcessor as(AuthenticatedAccount principal) {
        return authentication(new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_" + principal.accountRole().name()))));
    }

    @Test
    void httpAdminListsAndConfirmsRefundsAndOtherRolesAreRefused() throws Exception {
        UUID item = paidFeeItem();
        refunds.requestRefund(item, "Doctor on leave");
        mockMvc.perform(get("/api/v1/admin/refunds").param("status", "PENDING").param("size", "100").with(as(admin())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[?(@.itemId=='" + item + "')].status").value("REFUND_PENDING"))
                .andExpect(jsonPath("$.items[?(@.itemId=='" + item + "')].patientName").value("Hold Billing Patient"));
        mockMvc.perform(get("/api/v1/admin/refunds").with(as(receptionist))).andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/admin/refunds").param("status", "ALL").with(as(admin()))).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("MSG-54"));

        // UC56 AF2: only the admin (or owner) confirms a refund; the receptionist only requests it.
        mockMvc.perform(post("/api/v1/invoice-items/{id}/refund-confirmation", item).with(as(doctor())).with(csrf())
                .contentType("application/json").content("{\"note\":\"x\"}")).andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/invoice-items/{id}/refund-confirmation", item).with(as(admin())).with(csrf())
                        .contentType("application/json").content("{\"note\":\"Hoàn tiền mặt tại quầy\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REFUNDED"))
                .andExpect(jsonPath("$.amount").value(125000.0)).andExpect(jsonPath("$.patientName").value("Hold Billing Patient"));
        mockMvc.perform(post("/api/v1/invoice-items/{id}/refund-confirmation", item).with(as(admin())).with(csrf()))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("MSG-42"));
    }

    @Test
    void paidItemGoesToRefundPendingThenAnAdminConfirmsItWithAnAuditRow() {
        UUID item = paidFeeItem();
        refunds.requestRefund(item, "Bác sĩ nghỉ");
        refunds.requestRefund(item, "Another reason is ignored"); // idempotent: the first reason stays
        assertEquals("REFUND_PENDING", refundStatus(item));
        assertEquals("Bác sĩ nghỉ", jdbc.queryForObject("select refund_reason from invoice_items where id = ?", String.class, item));
        assertEquals("PAID", invoiceStatus(invoiceOf(item)));

        var pending = refunds.listRefunds(admin(), "PENDING", 0, 100).items().stream()
                .filter(refund -> refund.itemId().equals(item)).findFirst().orElseThrow();
        assertEquals(0, PRICE.compareTo(pending.amount()));
        assertEquals("Hold Billing Patient", pending.patientName());
        assertEquals("REFUND_PENDING", pending.status());

        assertEquals("ACCESS_DENIED", assertThrows(BillingException.class,
                () -> refunds.confirmRefund(item, "cash", doctor())).code());
        var done = refunds.confirmRefund(item, "Paid back in cash at the desk", admin());
        assertEquals("REFUNDED", done.status());
        assertEquals("Hold Billing Patient", done.patientName());
        assertNotNull(done.refundedAt());
        assertEquals("Paid back in cash at the desk", done.refundNote());
        assertEquals("Paid back in cash at the desk", jdbc.queryForObject("select refund_note from invoice_items where id = ?", String.class, item));
        assertEquals(doctorAccountId, jdbc.queryForObject("select refunded_by_account_id from invoice_items where id = ?", UUID.class, item));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where action = 'REFUND_CONFIRMED' "
                + "and record_type = 'INVOICE_ITEM' and entity_id = ? and actor_account_id = ?", Integer.class, item, doctorAccountId));

        assertEquals("MSG-42", assertThrows(BillingException.class, () -> refunds.confirmRefund(item, null, admin())).code());
        assertFalse(refunds.listRefunds(admin(), "PENDING", 0, 100).items().stream().anyMatch(r -> r.itemId().equals(item)));
        assertTrue(refunds.listRefunds(admin(), "REFUNDED", 0, 100).items().stream().anyMatch(r -> r.itemId().equals(item)));
        assertEquals("MSG-54", assertThrows(BillingException.class, () -> refunds.listRefunds(admin(), "ALL", 0, 20)).code());
        assertEquals("ACCESS_DENIED", assertThrows(BillingException.class, () -> refunds.listRefunds(doctor(), "PENDING", 0, 20)).code());
    }

    @Test
    void receptionistRequestsAdminRejectsThenRequestsAgainAndAdminApprovesWithEveryStepAudited() throws Exception {
        phase7AdminRecipient = createActiveAccount("ADMIN");
        phase7OwnerRecipient = createActiveAccount("OWNER");
        UUID item = paidFeeItem();
        refunds.requestRefund(item, "Doctor on leave");

        // The receptionist cannot pay the refund out on her own; she can only ask.
        mockMvc.perform(post("/api/v1/invoice-items/{id}/refund-confirmation", item).with(as(receptionist)).with(csrf())
                .contentType("application/json").content("{}")).andExpect(status().isForbidden());
        assertEquals("REFUND_PENDING", refundStatus(item));

        mockMvc.perform(post("/api/v1/invoice-items/{id}/refund-request", item).with(as(receptionist)).with(csrf())
                        .contentType("application/json").content("{\"note\":\"Patient waits at the desk\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REFUND_PENDING"))
                .andExpect(jsonPath("$.requestNote").value("Patient waits at the desk"));
        UUID firstRequestId = jdbc.queryForObject("select id from admin_requests where request_type='REFUND_APPROVAL' "
                + "and invoice_item_id=? and status='PENDING'", UUID.class, item);
        assertEquals(1, refundNotificationCount("REFUND_APPROVAL_SUBMITTED", phase7AdminRecipient, firstRequestId));
        assertEquals(1, refundNotificationCount("REFUND_APPROVAL_SUBMITTED", phase7OwnerRecipient, firstRequestId));
        assertEquals(0, refundNotificationCount("REFUND_APPROVAL_SUBMITTED", receptionistAccountId, firstRequestId));
        assertEquals(0, jdbc.queryForObject("select count(*) from notifications where related_id=? "
                + "and content like '%Patient waits at the desk%'", Integer.class, firstRequestId),
                "Notification text must not expose the refund request note");
        assertEquals(receptionistAccountId, jdbc.queryForObject(
                "select requested_by_account_id from admin_requests where request_type = 'REFUND_APPROVAL' "
                        + "and invoice_item_id = ? and status = 'PENDING'", UUID.class, item));
        assertNull(jdbc.queryForObject("select refund_requested_at from invoice_items where id = ?", Timestamp.class, item));
        // A request already waiting cannot be sent twice.
        mockMvc.perform(post("/api/v1/invoice-items/{id}/refund-request", item).with(as(receptionist)).with(csrf())
                .contentType("application/json").content("{}")).andExpect(status().isConflict());
        // Requested items come first in the list and carry who asked.
        var listed = refunds.listRefunds(admin(), "PENDING", 0, 100).items().stream()
                .filter(r -> r.itemId().equals(item)).findFirst().orElseThrow();
        assertNotNull(listed.requestedAt());
        assertEquals(receptionistAccountId, listed.requestedByAccountId());

        // The admin refuses (reason required): the item is owed again and the request is cleared.
        mockMvc.perform(post("/api/v1/invoice-items/{id}/refund-rejection", item).with(as(admin())).with(csrf())
                .contentType("application/json").content("{\"reason\":\" \"}")).andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/v1/invoice-items/{id}/refund-rejection", item).with(as(admin())).with(csrf())
                        .contentType("application/json").content("{\"reason\":\"Not owed\"}")).andExpect(status().isOk());
        assertEquals("REFUND_PENDING", refundStatus(item));
        assertNull(jdbc.queryForObject("select refund_requested_at from invoice_items where id = ?", Timestamp.class, item));
        assertEquals(1, jdbc.queryForObject("select count(*) from admin_requests where request_type = 'REFUND_APPROVAL' "
                + "and invoice_item_id = ? and status = 'REJECTED'", Integer.class, item));
        assertEquals(1, refundNotificationCount("REFUND_APPROVAL_REJECTED", receptionistAccountId, firstRequestId));
        assertEquals(0, refundNotificationCount("REFUND_APPROVAL_REJECTED", phase7AdminRecipient, firstRequestId));
        assertEquals(0, jdbc.queryForObject("select count(*) from notifications where related_id=? "
                + "and content like '%Not owed%'", Integer.class, firstRequestId));
        assertEquals("MSG-42", assertThrows(BillingException.class,
                () -> refunds.rejectRefundRequest(item, "Again", admin())).code());

        // Asked again, the admin approves after the money was paid back.
        refunds.requestRefundApproval(item, "Second try", receptionist);
        var done = refunds.confirmRefund(item, "Paid back in cash", admin());
        assertEquals("REFUNDED", done.status());
        assertEquals("REFUNDED", refundStatus(item));
        assertEquals(receptionistAccountId, done.requestedByAccountId());
        assertEquals("Paid back in cash", done.refundNote());
        assertEquals(1, jdbc.queryForObject("select count(*) from admin_requests where request_type = 'REFUND_APPROVAL' "
                + "and invoice_item_id = ? and status = 'APPROVED'", Integer.class, item));
        UUID approvedRequestId = jdbc.queryForObject("select id from admin_requests where request_type='REFUND_APPROVAL' "
                + "and invoice_item_id=? and status='APPROVED'", UUID.class, item);
        assertEquals(1, refundNotificationCount("REFUND_APPROVAL_APPROVED", receptionistAccountId, approvedRequestId));
        assertEquals(0, refundNotificationCount("REFUND_APPROVAL_APPROVED", phase7AdminRecipient, approvedRequestId));
        assertEquals(0, jdbc.queryForObject("select count(*) from notifications where related_id=? "
                + "and content like '%Paid back in cash%'", Integer.class, approvedRequestId));
        for (String action : List.of("REFUND_REQUESTED", "REFUND_REJECTED", "REFUND_CONFIRMED")) {
            assertTrue(jdbc.queryForObject("select count(*) from audit_logs where action = ? and record_type = 'INVOICE_ITEM' "
                    + "and entity_id = ?", Integer.class, action, item) >= 1, action);
        }
        assertEquals(2, jdbc.queryForObject("select count(*) from audit_logs where action = 'REFUND_REQUESTED' "
                + "and entity_id = ? and actor_account_id = ?", Integer.class, item, receptionistAccountId));
    }

    @Test
    void refundRequestNotificationFailureRollsBackRequestAndAudit() {
        phase7AdminRecipient = createActiveAccount("ADMIN");
        phase7OwnerRecipient = createActiveAccount("OWNER");
        UUID item = paidFeeItem();
        refunds.requestRefund(item, "Refund due to cancelled service");
        jdbc.execute("create function phase7_reject_refund_notification() returns trigger language plpgsql as $$ "
                + "begin if new.type = 'REFUND_APPROVAL_SUBMITTED' then "
                + "raise exception 'phase7 refund notification failure'; end if; return new; end; $$");
        jdbc.execute("create trigger phase7_reject_refund_notification before insert on notifications "
                + "for each row execute function phase7_reject_refund_notification()");

        try {
            RuntimeException failure = assertThrows(RuntimeException.class,
                    () -> refunds.requestRefundApproval(item, "Private refund request note", receptionist));
            assertTrue(causeContains(failure, "phase7 refund notification failure"));
            assertRefundApprovalRequestRolledBack(item, phase7AdminRecipient);
        } finally {
            jdbc.execute("drop trigger if exists phase7_reject_refund_notification on notifications");
            jdbc.execute("drop function if exists phase7_reject_refund_notification()");
        }
    }

    @Test
    void refundRequestAuditFailureRollsBackRequestBeforeNotificationDelivery() {
        phase7AdminRecipient = createActiveAccount("ADMIN");
        phase7OwnerRecipient = createActiveAccount("OWNER");
        UUID item = paidFeeItem();
        refunds.requestRefund(item, "Refund due to cancelled service");
        jdbc.execute("create function phase7_reject_refund_audit() returns trigger language plpgsql as $$ "
                + "begin if new.action = 'REFUND_REQUESTED' then "
                + "raise exception 'phase7 refund audit failure'; end if; return new; end; $$");
        jdbc.execute("create trigger phase7_reject_refund_audit before insert on audit_logs "
                + "for each row execute function phase7_reject_refund_audit()");

        try {
            RuntimeException failure = assertThrows(RuntimeException.class,
                    () -> refunds.requestRefundApproval(item, "Private refund request note", receptionist));
            assertTrue(causeContains(failure, "phase7 refund audit failure"));
            assertRefundApprovalRequestRolledBack(item, phase7AdminRecipient);
        } finally {
            jdbc.execute("drop trigger if exists phase7_reject_refund_audit on audit_logs");
            jdbc.execute("drop function if exists phase7_reject_refund_audit()");
        }
    }

    private void assertRefundApprovalRequestRolledBack(UUID item, UUID adminRecipient) {
        assertEquals("REFUND_PENDING", refundStatus(item), "The owed refund outcome remains unchanged");
        assertEquals(0, jdbc.queryForObject("select count(*) from admin_requests where invoice_item_id=? "
                + "and request_type='REFUND_APPROVAL'", Integer.class, item));
        assertEquals(0, jdbc.queryForObject("select count(*) from audit_logs where entity_id=? "
                + "and action='REFUND_REQUESTED' and actor_account_id=?", Integer.class, item,
                receptionistAccountId));
        assertEquals(0, jdbc.queryForObject("select count(*) from notifications where recipient_account_id=? "
                + "and type='REFUND_APPROVAL_SUBMITTED'", Integer.class, adminRecipient));
    }

    private static boolean causeContains(Throwable failure, String text) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause.getMessage() != null && cause.getMessage().contains(text)) return true;
        }
        return false;
    }

    private UUID createActiveAccount(String type) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into accounts (id, normalized_email, account_type, status, password_hash, created_at, updated_at) "
                        + "values (?, ?, ?, 'ACTIVE', 'integration-test', now(), now())",
                id, "phase7-" + type.toLowerCase() + "-" + id + "@example.test", type);
        return id;
    }

    private int refundNotificationCount(String type, UUID recipient, UUID requestId) {
        return jdbc.queryForObject("select count(*) from notifications where type=? and recipient_account_id=? "
                + "and related_kind='REFUND_REQUEST' and related_id=?", Integer.class, type, recipient, requestId);
    }

    @Test
    void confirmingAnItemThatWaitsForNoRefundIsMsg42AndAnUnknownItemIsMsg41() {
        UUID item = paidFeeItem();
        assertEquals("MSG-42", assertThrows(BillingException.class, () -> refunds.confirmRefund(item, null, admin())).code());
        assertEquals("MSG-41", assertThrows(BillingException.class, () -> refunds.confirmRefund(UUID.randomUUID(), null, admin())).code());
        assertEquals("MSG-41", assertThrows(BillingException.class, () -> refunds.requestRefund(UUID.randomUUID(), "x")).code());
    }

    @Test
    void anUnpaidItemIsVoidedAndTheInvoiceSettlesWithoutIt() {
        var invoice = invoiceFor(appointment("CONFIRMED", null));
        UUID fee = invoice.items().getFirst().id();
        UUID extra = UUID.randomUUID();
        jdbc.update("insert into invoice_items (id, invoice_id, line_number, service_id, description_snapshot, quantity, "
                + "unit_price_snapshot) values (?, ?, 2, ?, 'Extra', 1, 50000)", extra, invoice.id(), serviceId);
        payments.recordCounterPayment(invoice.id(), new CounterPaymentRequest(List.of(fee), "CASH"), receptionist, "v-" + UUID.randomUUID());
        assertEquals("OPEN", invoiceStatus(invoice.id()));

        refunds.requestRefund(extra, "Order cancelled before payment");

        assertNull(refundStatus(extra));
        assertNotNull(jdbc.queryForObject("select voided_at from invoice_items where id = ?", Timestamp.class, extra));
        assertEquals("PAID", invoiceStatus(invoice.id()));
        assertEquals(List.of("PAID", "VOID"), invoices.get(invoice.id(), receptionist).items().stream().map(i -> i.status()).toList());
    }

    @Test
    void aPayosPaymentThatArrivesForAnItemVoidedByARefundRequestIsFlaggedForRefund() {
        var invoice = invoiceFor(appointment("CONFIRMED", null));
        UUID fee = invoice.items().getFirst().id();
        var attempt = payments.createOnlineAttempt(invoice.id(), new PaymentAttemptRequest(List.of(fee), PaymentChannel.ONLINE),
                patient, "r-" + UUID.randomUUID());
        refunds.requestRefund(fee, "Appointment cancelled while the QR was open");
        assertEquals(List.of("VOID"), invoices.get(invoice.id(), receptionist).items().stream().map(i -> i.status()).toList());

        long orderCode = orderCode(attempt.id());
        payments.handleVerifiedGatewayEvent(new PaymentGateway.VerifiedGatewayEvent("PAYOS", orderCode, PRICE_LONG, "VND",
                "link-" + orderCode, "ref-" + orderCode, "00", true));

        assertEquals("CONFIRMED", attemptStatus(attempt.id()));
        assertEquals("REFUND_PENDING", refundStatus(fee));
        assertEquals(List.of("APPLIED:REFUND_PENDING_ITEM_VOID"), eventOutcomes(orderCode));
        assertTrue(refunds.listRefunds(admin(), "PENDING", 0, 100).items().stream().anyMatch(r -> r.itemId().equals(fee)));
    }

    @Test
    void clinicCancellationOfAPaidAppointmentNotifiesThePatientOnce() {
        UUID item = paidFeeItem();
        Instant start = Instant.now().plus(3, ChronoUnit.DAYS);
        refunds.requestRefund(item, "Doctor on leave", start);
        refunds.requestRefund(item, "Doctor on leave", start); // already pending: no second notification
        var notices = jdbc.queryForList("select content from notifications where recipient_account_id = ? "
                + "and related_kind = 'PAYMENT' and related_id = ?", String.class, patientAccountId, invoiceOf(item));
        assertEquals(1, notices.size());
        assertTrue(notices.getFirst().contains("đã bị hủy bởi phòng khám"));
        jdbc.update("delete from notifications where recipient_account_id = ?", patientAccountId);
    }

    @Test
    void aServiceOrderIsPaidOnlyWhileItsItemIsPaidAndStandingAndPublishesOneEvent() {
        var invoice = invoiceFor(appointment("CONFIRMED", null));
        UUID item = invoice.items().getFirst().id();
        insertServiceOrderFor(item);
        assertFalse(billingQuery.isServiceOrderPaid(orderId));
        assertFalse(billingQuery.isServiceOrderPaid(UUID.randomUUID()));
        assertEquals(0, events.stream(ServiceOrderPaidEvent.class).count());

        payments.recordCounterPayment(invoice.id(), new CounterPaymentRequest(List.of(item), "CASH"), receptionist, "e-" + UUID.randomUUID());

        assertTrue(billingQuery.isServiceOrderPaid(orderId));
        var published = events.stream(ServiceOrderPaidEvent.class).toList();
        assertEquals(1, published.size());
        assertEquals(new ServiceOrderPaidEvent(orderId, item, invoice.id()), published.getFirst());

        refunds.requestRefund(item, "Order cannot be performed");
        assertFalse(billingQuery.isServiceOrderPaid(orderId));
    }

    @Test
    void aPayosPaymentOfAServiceOrderItemPublishesTheEvent() {
        var invoice = invoiceFor(appointment("CONFIRMED", null));
        UUID item = invoice.items().getFirst().id();
        insertServiceOrderFor(item);
        var attempt = payments.createOnlineAttempt(invoice.id(), patient, "pe-" + UUID.randomUUID());
        assertFalse(billingQuery.isServiceOrderPaid(orderId));
        long orderCode = orderCode(attempt.id());
        payments.handleVerifiedGatewayEvent(new PaymentGateway.VerifiedGatewayEvent("PAYOS", orderCode, PRICE_LONG, "VND",
                "link-" + orderCode, "ref-" + orderCode, "00", true));
        assertTrue(billingQuery.isServiceOrderPaid(orderId));
        assertEquals(1, events.stream(ServiceOrderPaidEvent.class).count());
    }

    private void insertServiceOrderFor(UUID itemId) {
        Instant now = Instant.now();
        jdbc.update("insert into visits (id, patient_profile_id, source, arrived_at, checked_in_at, created_by_account_id, status) "
                + "values (?, ?, 'WALK_IN', ?, ?, ?, 'OPEN')", visitId, patientProfileId, Timestamp.from(now), Timestamp.from(now),
                receptionistAccountId);
        UUID round = UUID.randomUUID();
        jdbc.update("insert into service_order_rounds (id,visit_id,round_number,ordered_by_doctor_id,ordered_at,created_at) "
                + "values (?,?,1,?,now(),now())", round, visitId, doctorProfileId);
        jdbc.update("insert into service_orders (id,order_code,ordering_round_id,visit_id,"
                + "patient_id,service_id,service_name_snapshot,service_type,requesting_doctor_id,clinical_reason,body_area,price_snapshot,"
                + "order_status,payment_status,cancel_reason,created_at,updated_at) values (?,?,?,?,?,?,'Order snapshot',"
                + "'IMAGING',?,'Pain','KNEE',125000,'ORDERED','PENDING_PAYMENT',null,now(),now())",
                orderId, "RF-" + orderId.toString().substring(0, 8), round, visitId, patientProfileId, serviceId, doctorProfileId);
        jdbc.update("update invoice_items set service_order_id = ? where id = ?", orderId, itemId);
    }

    @org.junit.jupiter.api.BeforeEach
    void seedActiveReceptionistShift() {
        if (receptionistProfileId != null) return;
        receptionistProfileId = UUID.randomUUID();
        receptionistRoomId = UUID.randomUUID();
        jdbc.update("insert into staff_profiles (id, account_id, display_name, work_contact) values (?, ?, 'Hold Receptionist', '')",
                receptionistProfileId, receptionistAccountId);
        jdbc.update("insert into rooms (id, room_code, display_label, room_type) values (?, ?, 'Hold Reception', 'RECEPTION')",
                receptionistRoomId, "HR-" + receptionistRoomId.toString().substring(0, 8));
        Instant now = clock.instant();
        jdbc.update("insert into work_shifts (id, staff_profile_id, room_id, starts_at, ends_at) values (?, ?, ?, ?, ?)",
                UUID.randomUUID(), receptionistProfileId, receptionistRoomId,
                Timestamp.from(now.minusSeconds(3600)), Timestamp.from(now.plusSeconds(14400)));
    }

    @Test
    void counterCashRefundFlowRejectsWeekendAndPastThenHandoverAndPatientConfirmReceiptPersistAudit() throws Exception {
        UUID appointmentId = appointment("CONFIRMED", null);
        var invoice = invoiceFor(appointmentId);
        UUID item = invoice.items().getFirst().id();
        payments.recordCounterPayment(invoice.id(), new CounterPaymentRequest(List.of(item), "CASH"), receptionist,
                "counter-e2e-" + UUID.randomUUID());

        mockMvc.perform(post("/api/v1/admin/appointments/{id}/unavailability-refund-offer", appointmentId)
                        .with(as(admin())).with(csrf()))
                .andExpect(status().isNoContent());

        LocalDate today = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        LocalDate pastDate = today.minusDays(1);
        LocalDate weekendDate = today.plusDays(1);
        while (weekendDate.getDayOfWeek() != DayOfWeek.SATURDAY && weekendDate.getDayOfWeek() != DayOfWeek.SUNDAY) {
            weekendDate = weekendDate.plusDays(1);
        }
        LocalDate weekdayDate = today.plusDays(1);
        while (weekdayDate.getDayOfWeek() == DayOfWeek.SATURDAY || weekdayDate.getDayOfWeek() == DayOfWeek.SUNDAY) {
            weekdayDate = weekdayDate.plusDays(1);
        }

        // Past and weekend pickup dates must be rejected
        mockMvc.perform(post("/api/v1/appointments/{id}/unavailability-refund", appointmentId)
                        .with(as(patient)).with(csrf()).contentType("application/json")
                        .content("{\"method\":\"COUNTER\",\"refundDate\":\"" + pastDate + "\",\"reason\":\"Past\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("MSG-31"));
        mockMvc.perform(post("/api/v1/appointments/{id}/unavailability-refund", appointmentId)
                        .with(as(patient)).with(csrf()).contentType("application/json")
                        .content("{\"method\":\"COUNTER\",\"refundDate\":\"" + weekendDate + "\",\"reason\":\"Weekend\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("MSG-31"));

        // Valid future weekday succeeds
        mockMvc.perform(post("/api/v1/appointments/{id}/unavailability-refund", appointmentId)
                        .with(as(patient)).with(csrf()).contentType("application/json")
                        .content("{\"method\":\"COUNTER\",\"refundDate\":\"" + weekdayDate + "\",\"reason\":\"Nhận tiền mặt\"}"))
                .andExpect(status().isNoContent());
        assertEquals("REFUND_PENDING", refundStatus(item));
        assertEquals("COUNTER", jdbc.queryForObject("select refund_method from invoice_items where id = ?", String.class, item));
        assertEquals(weekdayDate, jdbc.queryForObject("select refund_pickup_date from invoice_items where id = ?", LocalDate.class, item));

        // Receptionist hands over counter refund
        mockMvc.perform(post("/api/v1/invoice-items/{id}/counter-refund-handover", item)
                        .with(as(receptionist)).with(csrf()).contentType("application/json")
                        .content("{\"note\":\"CCCD 079090001234\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REFUNDED"))
                .andExpect(jsonPath("$.method").value("COUNTER"))
                .andExpect(jsonPath("$.refundedByAccountId").value(receptionistAccountId.toString()));

        // Patient confirms receipt
        mockMvc.perform(post("/api/v1/appointments/{id}/refund-receipt", appointmentId)
                        .with(as(patient)).with(csrf()).contentType("application/json")
                        .content("{\"received\":true}"))
                .andExpect(status().isNoContent());

        assertEquals("REFUNDED", refundStatus(item));
        assertEquals(receptionistAccountId, jdbc.queryForObject(
                "select refunded_by_account_id from invoice_items where id = ?", UUID.class, item));
        assertEquals("RECEIVED", jdbc.queryForObject(
                "select refund_receipt_status from invoice_items where id = ?", String.class, item));
        assertNotNull(jdbc.queryForObject(
                "select refund_receipt_at from invoice_items where id = ?", Timestamp.class, item));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where action = 'REFUND_HANDED_OVER' "
                + "and record_type = 'INVOICE_ITEM' and entity_id = ? and actor_account_id = ?",
                Integer.class, item, receptionistAccountId));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where action = 'REFUND_RECEIPT_CONFIRMED' "
                + "and record_type = 'INVOICE' and entity_id = ? and actor_account_id = ?",
                Integer.class, invoice.id(), patientAccountId));
    }

    @Test
    void bankTransferWithOtpAndDisputeRetransferredThenPatientConfirmsReceipt() throws Exception {
        UUID appointmentId = appointment("CONFIRMED", null);
        var invoice = invoiceFor(appointmentId);
        UUID item = invoice.items().getFirst().id();
        payments.recordCounterPayment(invoice.id(), new CounterPaymentRequest(List.of(item), "CASH"), receptionist,
                "bank-retransfer-" + UUID.randomUUID());

        mockMvc.perform(post("/api/v1/admin/appointments/{id}/unavailability-refund-offer", appointmentId)
                        .with(as(admin())).with(csrf()))
                .andExpect(status().isNoContent());

        // Issue OTP and capture code sent via EmailDeliveryService
        mockMvc.perform(post("/api/v1/appointments/{id}/unavailability-refund/otp", appointmentId)
                        .with(as(patient)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.maskedEmail").isNotEmpty());
        ArgumentCaptor<String> otpCaptor = ArgumentCaptor.forClass(String.class);
        verify(emailDelivery, atLeastOnce()).sendVerificationCode(
                eq("hold-billing-" + patientAccountId + "@example.test"), otpCaptor.capture(), eq(patientAccountId));
        String otp = otpCaptor.getValue();

        // Patient chooses bank transfer with OTP
        mockMvc.perform(post("/api/v1/appointments/{id}/unavailability-refund", appointmentId)
                        .with(as(patient)).with(csrf()).contentType("application/json")
                        .content("{\"method\":\"BANK_TRANSFER\",\"bankBin\":\"970436\",\"accountNumber\":\"0123456789\","
                                + "\"accountName\":\"NGUYEN VAN A\",\"otpCode\":\"" + otp + "\",\"reason\":\"Chuyển khoản\"}"))
                .andExpect(status().isNoContent());
        assertEquals("BANK_TRANSFER", jdbc.queryForObject(
                "select refund_method from invoice_items where id = ?", String.class, item));
        assertNotNull(jdbc.queryForObject(
                "select consumed_at from verification_codes where account_id = ? and purpose = 'REFUND_BANK' "
                        + "order by created_at desc limit 1", Timestamp.class, patientAccountId));

        // Admin confirms transfer
        mockMvc.perform(post("/api/v1/invoice-items/{id}/refund-confirmation", item)
                        .with(as(admin())).with(csrf()).contentType("application/json")
                        .content("{\"note\":\"VietQR FT100001\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REFUNDED"));

        // Patient reports NOT_RECEIVED
        mockMvc.perform(post("/api/v1/appointments/{id}/refund-receipt", appointmentId)
                        .with(as(patient)).with(csrf()).contentType("application/json")
                        .content("{\"received\":false}"))
                .andExpect(status().isNoContent());
        assertEquals("NOT_RECEIVED", jdbc.queryForObject(
                "select refund_receipt_status from invoice_items where id = ?", String.class, item));

        // Admin resolves via RETRANSFERRED
        mockMvc.perform(post("/api/v1/invoice-items/{id}/refund-dispute-resolution", item)
                        .with(as(admin())).with(csrf()).contentType("application/json")
                        .content("{\"resolution\":\"RETRANSFERRED\",\"note\":\"Chuyển lại lần 2 FT100002\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.disputeResolution").value("RETRANSFERRED"));

        var disputeRow = jdbc.queryForMap("select refund_dispute_resolution, refund_dispute_resolved_at, "
                + "refund_dispute_resolved_by_account_id, refund_dispute_note, refund_receipt_status, refund_receipt_at "
                + "from invoice_items where id = ?", item);
        assertEquals("RETRANSFERRED", disputeRow.get("refund_dispute_resolution"));
        assertNotNull(disputeRow.get("refund_dispute_resolved_at"));
        assertEquals(doctorAccountId, disputeRow.get("refund_dispute_resolved_by_account_id"));
        assertEquals("Chuyển lại lần 2 FT100002", disputeRow.get("refund_dispute_note"));
        assertNull(disputeRow.get("refund_receipt_status"));
        assertNull(disputeRow.get("refund_receipt_at"));

        // Patient confirms RECEIVED after retransfer
        mockMvc.perform(post("/api/v1/appointments/{id}/refund-receipt", appointmentId)
                        .with(as(patient)).with(csrf()).contentType("application/json")
                        .content("{\"received\":true}"))
                .andExpect(status().isNoContent());
        assertEquals("RECEIVED", jdbc.queryForObject(
                "select refund_receipt_status from invoice_items where id = ?", String.class, item));
        assertNotNull(jdbc.queryForObject(
                "select refund_receipt_at from invoice_items where id = ?", Timestamp.class, item));
    }

    @Test
    void bankTransferDisputeVerifiedSentPersistsNoteAndRejectsDuplicateResolution() throws Exception {
        UUID appointmentId = appointment("CONFIRMED", null);
        var invoice = invoiceFor(appointmentId);
        UUID item = invoice.items().getFirst().id();
        payments.recordCounterPayment(invoice.id(), new CounterPaymentRequest(List.of(item), "CASH"), receptionist,
                "bank-verified-" + UUID.randomUUID());

        mockMvc.perform(post("/api/v1/admin/appointments/{id}/unavailability-refund-offer", appointmentId)
                        .with(as(admin())).with(csrf()))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/v1/appointments/{id}/unavailability-refund/otp", appointmentId)
                        .with(as(patient)).with(csrf()))
                .andExpect(status().isOk());
        ArgumentCaptor<String> otpCaptor = ArgumentCaptor.forClass(String.class);
        verify(emailDelivery, atLeastOnce()).sendVerificationCode(
                eq("hold-billing-" + patientAccountId + "@example.test"), otpCaptor.capture(), eq(patientAccountId));

        mockMvc.perform(post("/api/v1/appointments/{id}/unavailability-refund", appointmentId)
                        .with(as(patient)).with(csrf()).contentType("application/json")
                        .content("{\"method\":\"BANK_TRANSFER\",\"bankBin\":\"970418\",\"accountNumber\":\"9876543210\","
                                + "\"accountName\":\"TRAN THI B\",\"otpCode\":\"" + otpCaptor.getValue() + "\",\"reason\":\"Chuyển khoản\"}"))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/v1/invoice-items/{id}/refund-confirmation", item)
                        .with(as(admin())).with(csrf()).contentType("application/json")
                        .content("{\"note\":\"VietQR FT200001\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/appointments/{id}/refund-receipt", appointmentId)
                        .with(as(patient)).with(csrf()).contentType("application/json")
                        .content("{\"received\":false}"))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/v1/invoice-items/{id}/refund-dispute-resolution", item)
                        .with(as(admin())).with(csrf()).contentType("application/json")
                        .content("{\"resolution\":\"VERIFIED_SENT\",\"note\":\"Đã đối soát sao kê FT200001\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.disputeResolution").value("VERIFIED_SENT"))
                .andExpect(jsonPath("$.receiptStatus").value("NOT_RECEIVED"));

        var disputeRow = jdbc.queryForMap("select refund_dispute_resolution, refund_dispute_resolved_at, "
                + "refund_dispute_resolved_by_account_id, refund_dispute_note, refund_receipt_status "
                + "from invoice_items where id = ?", item);
        assertEquals("VERIFIED_SENT", disputeRow.get("refund_dispute_resolution"));
        assertNotNull(disputeRow.get("refund_dispute_resolved_at"));
        assertEquals(doctorAccountId, disputeRow.get("refund_dispute_resolved_by_account_id"));
        assertEquals("Đã đối soát sao kê FT200001", disputeRow.get("refund_dispute_note"));
        assertEquals("NOT_RECEIVED", disputeRow.get("refund_receipt_status"));

        // Duplicate resolution must be rejected
        mockMvc.perform(post("/api/v1/invoice-items/{id}/refund-dispute-resolution", item)
                        .with(as(admin())).with(csrf()).contentType("application/json")
                        .content("{\"resolution\":\"RETRANSFERRED\",\"note\":\"Duplicate resolution\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("MSG-42"));
    }

    @Test
    void otherPatientCannotConfirmOrDisputeReceiptAndReceptionistCannotHandOverBankTransferRefund() throws Exception {
        UUID otherPatientAccountId = createActiveAccount("PATIENT");
        AuthenticatedAccount otherPatient = new AuthenticatedAccount(otherPatientAccountId, AccountRole.PATIENT, UUID.randomUUID());
        try {
            UUID appointmentId = appointment("CONFIRMED", null);
            var invoice = invoiceFor(appointmentId);
            UUID item = invoice.items().getFirst().id();
            payments.recordCounterPayment(invoice.id(), new CounterPaymentRequest(List.of(item), "CASH"), receptionist,
                    "edge-auth-" + UUID.randomUUID());

            mockMvc.perform(post("/api/v1/admin/appointments/{id}/unavailability-refund-offer", appointmentId)
                            .with(as(admin())).with(csrf()))
                    .andExpect(status().isNoContent());

            mockMvc.perform(post("/api/v1/appointments/{id}/unavailability-refund/otp", appointmentId)
                            .with(as(patient)).with(csrf()))
                    .andExpect(status().isOk());
            ArgumentCaptor<String> otpCaptor = ArgumentCaptor.forClass(String.class);
            verify(emailDelivery, atLeastOnce()).sendVerificationCode(
                    eq("hold-billing-" + patientAccountId + "@example.test"), otpCaptor.capture(), eq(patientAccountId));

            mockMvc.perform(post("/api/v1/appointments/{id}/unavailability-refund", appointmentId)
                            .with(as(patient)).with(csrf()).contentType("application/json")
                            .content("{\"method\":\"BANK_TRANSFER\",\"bankBin\":\"970436\",\"accountNumber\":\"0123456789\","
                                    + "\"accountName\":\"NGUYEN VAN A\",\"otpCode\":\"" + otpCaptor.getValue() + "\",\"reason\":\"Chuyển khoản\"}"))
                    .andExpect(status().isNoContent());

            // Receptionist cannot hand over a BANK_TRANSFER refund item at the counter
            mockMvc.perform(post("/api/v1/invoice-items/{id}/counter-refund-handover", item)
                            .with(as(receptionist)).with(csrf()).contentType("application/json")
                            .content("{\"note\":\"Try counter handover on bank transfer\"}"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.error.code").value("MSG-42"));
            assertEquals("REFUND_PENDING", refundStatus(item));
            assertNull(jdbc.queryForObject("select refunded_by_account_id from invoice_items where id = ?", UUID.class, item));
            assertEquals(0, jdbc.queryForObject("select count(*) from audit_logs where action = 'REFUND_HANDED_OVER' "
                    + "and record_type = 'INVOICE_ITEM' and entity_id = ?", Integer.class, item));

            // Admin confirms the bank transfer
            mockMvc.perform(post("/api/v1/invoice-items/{id}/refund-confirmation", item)
                            .with(as(admin())).with(csrf()).contentType("application/json")
                            .content("{\"note\":\"VietQR FT300001\"}"))
                    .andExpect(status().isOk());

            // Another patient cannot confirm RECEIVED or report NOT_RECEIVED on someone else's refund
            jakarta.servlet.ServletException confirmDenied = assertThrows(jakarta.servlet.ServletException.class, () ->
                    mockMvc.perform(post("/api/v1/appointments/{id}/refund-receipt", appointmentId)
                            .with(as(otherPatient)).with(csrf()).contentType("application/json")
                            .content("{\"received\":true}")));
            assertEquals("NOT_FOUND", confirmDenied.getCause().getMessage());
            jakarta.servlet.ServletException disputeDenied = assertThrows(jakarta.servlet.ServletException.class, () ->
                    mockMvc.perform(post("/api/v1/appointments/{id}/refund-receipt", appointmentId)
                            .with(as(otherPatient)).with(csrf()).contentType("application/json")
                            .content("{\"received\":false}")));
            assertEquals("NOT_FOUND", disputeDenied.getCause().getMessage());
            assertNull(jdbc.queryForObject("select refund_receipt_status from invoice_items where id = ?", String.class, item));
        } finally {
            jdbc.update("delete from accounts where id = ?", otherPatientAccountId);
        }
    }
}
