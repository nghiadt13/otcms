package fu.fa26.sep490.g58.otcms_be.adminrequest;

import static org.junit.jupiter.api.Assertions.assertEquals;

import fu.fa26.sep490.g58.otcms_be.support.LocalPostgresTest;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

/** Exercises the V157 refund-request backfill on an isolated schema upgraded from V160. */
@SpringBootTest
@LocalPostgresTest
class AdminRequestsMigrationPostgresTest {
    @Autowired DataSource dataSource;
    @Autowired JdbcTemplate jdbc;

    @Test
    void v161BackfillsPendingAndRefundedRequestsWithoutChangingInvoiceItems() {
        String schema = "phase6_refund_backfill_" + UUID.randomUUID().toString().replace("-", "");
        jdbc.execute("create schema " + schema);
        try {
            flyway(schema, "160").migrate();
            UUID patientAccount = account(schema, "PATIENT");
            UUID receptionist = account(schema, "RECEPTIONIST");
            UUID admin = account(schema, "ADMIN");
            UUID patient = UUID.randomUUID();
            UUID doctorAccount = account(schema, "DOCTOR");
            UUID doctor = UUID.randomUUID();
            UUID service = UUID.randomUUID();
            jdbc.update("insert into " + schema + ".patient_profiles (id,account_id,full_name,phone_canonical,"
                            + "phone_owner_type,date_of_birth,gender) values (?,?,'Migration patient',?,'PATIENT','1990-01-01','OTHER')",
                    patient, patientAccount, "+849" + patient.toString().replace("-", "").substring(0, 9));
            jdbc.update("insert into " + schema + ".staff_profiles (is_doctor,id,account_id,display_name) "
                    + "values (true,?,?,'Migration doctor')", doctor, doctorAccount);
            jdbc.update("insert into " + schema + ".clinic_services (id,name,service_type,price,duration_minutes,"
                    + "buffer_minutes,online_bookable,active) values (?, 'Migration service','EXAMINATION',100,30,0,true,true)",
                    service);
            jdbc.update("insert into " + schema + ".doctor_services (doctor_profile_id,service_id,active) "
                    + "values (?,?,true)", doctor, service);
            Instant startsAt = Instant.parse("2027-01-15T02:00:00Z");
            UUID pendingAppointment = appointment(schema, patient, service, doctor, receptionist, startsAt);
            UUID refundedAppointment = appointment(schema, patient, service, doctor, receptionist,
                    startsAt.plusSeconds(3600));
            UUID pendingItem = invoiceItem(schema, patient, patientAccount, pendingAppointment, service, "REFUND_PENDING",
                    receptionist, null, startsAt.minusSeconds(7200), null, null, "Needs review", null);
            Instant refundedAt = startsAt.minusSeconds(3600);
            UUID refundedItem = invoiceItem(schema, patient, patientAccount, refundedAppointment, service, "REFUNDED",
                    receptionist, admin, startsAt.minusSeconds(10800), refundedAt, "Returned by bank", "Second note", "Paid back");

            assertEquals(1, flyway(schema, "161").migrate().migrationsExecuted);
            assertEquals(1, jdbc.queryForObject("select count(*) from " + schema + ".admin_requests where "
                            + "request_type='REFUND_APPROVAL' and invoice_item_id=? and requested_by_account_id=? "
                            + "and status='PENDING' and created_at=? and request_note='Needs review' "
                            + "and resolved_by_account_id is null and resolved_at is null",
                    Integer.class, pendingItem, receptionist, Timestamp.from(startsAt.minusSeconds(7200))));
            assertEquals(1, jdbc.queryForObject("select count(*) from " + schema + ".admin_requests where "
                            + "request_type='REFUND_APPROVAL' and invoice_item_id=? and requested_by_account_id=? "
                            + "and status='APPROVED' and created_at=? and request_note='Second note' "
                            + "and resolved_by_account_id=? and resolved_at=? and resolution_note='Paid back'",
                    Integer.class, refundedItem, receptionist, Timestamp.from(startsAt.minusSeconds(10800)), admin,
                    Timestamp.from(refundedAt)));
            assertEquals("REFUND_PENDING", jdbc.queryForObject("select refund_status from " + schema
                    + ".invoice_items where id=?", String.class, pendingItem));
            assertEquals("REFUNDED", jdbc.queryForObject("select refund_status from " + schema
                    + ".invoice_items where id=?", String.class, refundedItem));
            assertEquals(Timestamp.from(startsAt.minusSeconds(7200)), jdbc.queryForObject(
                    "select refund_requested_at from " + schema + ".invoice_items where id=?",
                    Timestamp.class, pendingItem));
        } finally {
            jdbc.execute("drop schema if exists " + schema + " cascade");
        }
    }

    private Flyway flyway(String schema, String target) {
        return Flyway.configure().dataSource(dataSource).schemas(schema).defaultSchema(schema)
                .locations("classpath:db/migration").outOfOrder(true)
                .target(MigrationVersion.fromVersion(target)).load();
    }

    private UUID account(String schema, String type) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into " + schema + ".accounts (id,normalized_email,account_type,status,created_at,updated_at) "
                + "values (?,?,?,'ACTIVE',now(),now())", id, id + "@phase6-backfill.test", type);
        return id;
    }

    private UUID appointment(String schema, UUID patient, UUID service, UUID doctor, UUID createdBy, Instant startsAt) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into " + schema + ".appointments (id,patient_profile_id,service_id,doctor_profile_id,"
                        + "status,booking_source,purpose,start_time,end_time,duration_minutes,buffer_minutes,created_by_account_id) "
                        + "values (?,?,?,?,'CONFIRMED','RECEPTIONIST_ASSISTED','Migration test',?,?,30,0,?)",
                id, patient, service, doctor, Timestamp.from(startsAt), Timestamp.from(startsAt.plusSeconds(1800)), createdBy);
        return id;
    }

    private UUID invoiceItem(String schema, UUID patient, UUID patientAccount, UUID appointment, UUID service,
            String refundStatus, UUID requester, UUID refundedBy, Instant requestedAt, Instant refundedAt,
            String refundReason, String requestNote, String itemRefundNote) {
        UUID invoice = UUID.randomUUID();
        jdbc.update("insert into " + schema + ".invoices (id,invoice_number,patient_profile_id,appointment_id,"
                        + "source_type,source_fingerprint,created_by_account_id) values (?,?,?,?,'APPOINTMENT',?,?)",
                invoice, "P6-" + invoice, patient, appointment, String.format("%064x", invoice.getLeastSignificantBits()),
                patientAccount);
        UUID item = UUID.randomUUID();
        jdbc.update("insert into " + schema + ".invoice_items (id,invoice_id,line_number,service_id,description_snapshot,"
                        + "quantity,unit_price_snapshot,refund_status,refund_reason,refund_requested_at,"
                        + "refund_requested_by_account_id,refund_request_note,refunded_at,refunded_by_account_id,refund_note) "
                        + "values (?,?,1,?,'Migration item',1,100,?,?,?,?,?,?,?,?)",
                item, invoice, service, refundStatus, refundReason, Timestamp.from(requestedAt), requester, requestNote,
                refundedAt == null ? null : Timestamp.from(refundedAt), refundedBy, itemRefundNote);
        return item;
    }
}
