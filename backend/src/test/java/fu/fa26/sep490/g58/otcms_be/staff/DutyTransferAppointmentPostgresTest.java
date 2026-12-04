package fu.fa26.sep490.g58.otcms_be.staff;

import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.support.LocalPostgresTest;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@LocalPostgresTest
@Transactional
class DutyTransferAppointmentPostgresTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;

    @Test
    void confirmedAppointmentTransfersWithShiftAndAudit() throws Exception {
        UUID admin = account("ADMIN"), patientAccount = account("PATIENT");
        UUID source = doctor(account("DOCTOR")), target = doctor(account("DOCTOR"));
        UUID patient = UUID.randomUUID(), service = UUID.randomUUID(), room = UUID.randomUUID();
        UUID shift = UUID.randomUUID(), appointment = UUID.randomUUID();
        Instant start = Instant.now().plus(7, ChronoUnit.DAYS).truncatedTo(ChronoUnit.HOURS);
        Instant end = start.plus(1, ChronoUnit.HOURS);
        jdbc.update("insert into patient_profiles (id,account_id,full_name,phone_canonical,phone_owner_type,date_of_birth,gender) values (?,?,'Patient',?,'PATIENT','1990-01-01','OTHER')", patient, patientAccount, "+849" + UUID.randomUUID().toString().replace("-", "").substring(0, 9));
        jdbc.update("insert into clinic_services (id,name,duration_minutes,buffer_minutes,online_bookable,active) values (?,'Transfer test',30,5,true,true)", service);
        jdbc.update("insert into doctor_services (doctor_profile_id,service_id,active) values (?,?,true)", target, service);
        jdbc.update("insert into doctor_services (doctor_profile_id,service_id,active) values (?,?,true)", source, service);
        jdbc.update("insert into rooms (id,room_code,display_label,room_type) values (?,?,?,'EXAMINATION')", room, room.toString(), "Room " + room);
        jdbc.update("insert into work_shifts (id,staff_profile_id,room_id,starts_at,ends_at,booking_published_at) values (?,?,?,?,?,?)", shift, source, room, Timestamp.from(start), Timestamp.from(end), Timestamp.from(start.minusSeconds(3600)));
        jdbc.update("insert into appointments (id,patient_profile_id,service_id,doctor_profile_id,status,booking_source,purpose,start_time,end_time,duration_minutes,buffer_minutes,created_by_account_id) values (?,?,?,?,'CONFIRMED','PATIENT_ONLINE','Exam',?,?,30,5,?)", appointment, patient, service, source, Timestamp.from(start), Timestamp.from(start.plusSeconds(1800)), patientAccount);
        var principal = new AuthenticatedAccount(admin, AccountRole.ADMIN, UUID.randomUUID());
        var auth = authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
        String body = "{\"startsAt\":\"%s\",\"endsAt\":\"%s\",\"targetStaffId\":\"%s\"}".formatted(start, end, target);
        String url = "/api/v1/admin/staff-shifts/" + shift + "/slots/";
        mvc.perform(post(url + "reassign-preview").with(auth).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.canConfirm").value(true))
                .andExpect(jsonPath("$.items[0].disposition").value("TRANSFER"));
        mvc.perform(post(url + "reassign").with(auth).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isNoContent());
        assertEquals(target, jdbc.queryForObject("select doctor_profile_id from appointments where id=?", UUID.class, appointment));
        assertEquals(target, jdbc.queryForObject("select staff_profile_id from work_shifts where id=?", UUID.class, shift));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit_logs where source='appointment_audits' and entity_id=? and action='DOCTOR_REASSIGNED'", Integer.class, appointment));
    }

    @Test
    void checkedInWaitingPatientMovesWithQueueAndPreservesCheckIn() throws Exception {
        var f = checkedInFixture("WAITING", false);
        previewAndTransfer(f, "TRANSFER");
        assertEquals(f.target(), jdbc.queryForObject("select doctor_profile_id from appointments where id=?", UUID.class, f.appointment()));
        assertEquals("CHECKED_IN", jdbc.queryForObject("select status from appointments where id=?", String.class, f.appointment()));
        assertEquals(f.target(), jdbc.queryForObject("select doctor_profile_id from queue_entries where id=?", UUID.class, f.queue()));
        assertEquals(f.targetRoom(), jdbc.queryForObject("select room_id from queue_entries where id=?", UUID.class, f.queue()));
        assertEquals("WAITING", jdbc.queryForObject("select status from queue_entries where id=?", String.class, f.queue()));
        assertEquals(1, jdbc.queryForObject("select count(*) from visits where id=? and checked_in_at is not null", Integer.class, f.visit()));
    }

    @Test
    void calledPatientRemainsWithOriginalDoctorWhileShiftTransfers() throws Exception {
        var f = checkedInFixture("CALLED", true);
        previewAndTransfer(f, "RETAIN");
        assertEquals(f.source(), jdbc.queryForObject("select doctor_profile_id from appointments where id=?", UUID.class, f.appointment()));
        assertEquals(f.source(), jdbc.queryForObject("select doctor_profile_id from queue_entries where id=?", UUID.class, f.queue()));
        assertEquals("CALLED", jdbc.queryForObject("select status from queue_entries where id=?", String.class, f.queue()));
        assertEquals(1, jdbc.queryForObject("select count(*) from work_shifts where staff_profile_id=? and segment_status='ACTIVE' and starts_at<=? and ends_at>=?", Integer.class, f.target(), Timestamp.from(f.start()), Timestamp.from(f.end())));
    }

    private void previewAndTransfer(Fixture f, String disposition) throws Exception {
        var principal = new AuthenticatedAccount(f.admin(), AccountRole.ADMIN, UUID.randomUUID());
        var auth = authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
        String body = "{\"startsAt\":\"%s\",\"endsAt\":\"%s\",\"targetStaffId\":\"%s\"}".formatted(f.start(), f.end(), f.target());
        String url = "/api/v1/admin/staff-shifts/" + f.shift() + "/slots/";
        mvc.perform(post(url + "reassign-preview").with(auth).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.canConfirm").value(true))
                .andExpect(jsonPath("$.items[0].disposition").value(disposition));
        mvc.perform(post(url + "reassign").with(auth).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isNoContent());
    }

    private Fixture checkedInFixture(String queueStatus, boolean existingTargetShift) {
        UUID admin = account("ADMIN"), patientAccount = account("PATIENT"), receptionist = account("RECEPTIONIST");
        UUID source = doctor(account("DOCTOR")), target = doctor(account("DOCTOR"));
        UUID patient = UUID.randomUUID(), service = UUID.randomUUID(), room = UUID.randomUUID();
        UUID targetRoom = existingTargetShift ? UUID.randomUUID() : room;
        UUID shift = UUID.randomUUID(), appointment = UUID.randomUUID(), visit = UUID.randomUUID(), queue = UUID.randomUUID();
        Instant start = Instant.now().plus(7, ChronoUnit.DAYS).truncatedTo(ChronoUnit.HOURS), end = start.plusSeconds(3600);
        jdbc.update("insert into patient_profiles (id,account_id,full_name,phone_canonical,phone_owner_type,date_of_birth,gender) values (?,?,'Patient',?,'PATIENT','1990-01-01','OTHER')", patient, patientAccount, "+849" + UUID.randomUUID().toString().replace("-", "").substring(0, 9));
        jdbc.update("insert into clinic_services (id,name,duration_minutes,buffer_minutes,online_bookable,active) values (?,'Transfer test',30,5,true,true)", service);
        jdbc.update("insert into doctor_services (doctor_profile_id,service_id,active) values (?,?,true),(?,?,true)", target, service, source, service);
        jdbc.update("insert into rooms (id,room_code,display_label,room_type) values (?,?,?,'EXAMINATION')", room, room.toString(), "Room " + room);
        if (existingTargetShift) jdbc.update("insert into rooms (id,room_code,display_label,room_type) values (?,?,?,'EXAMINATION')", targetRoom, targetRoom.toString(), "Room " + targetRoom);
        jdbc.update("insert into work_shifts (id,staff_profile_id,room_id,starts_at,ends_at,booking_published_at) values (?,?,?,?,?,?)", shift, source, room, Timestamp.from(start), Timestamp.from(end), Timestamp.from(start.minusSeconds(3600)));
        if (existingTargetShift) jdbc.update("insert into work_shifts (id,staff_profile_id,room_id,starts_at,ends_at,booking_published_at) values (?,?,?,?,?,?)", UUID.randomUUID(), target, targetRoom, Timestamp.from(start), Timestamp.from(end), Timestamp.from(start.minusSeconds(3600)));
        jdbc.update("insert into appointments (id,patient_profile_id,service_id,doctor_profile_id,status,booking_source,purpose,start_time,end_time,duration_minutes,buffer_minutes,created_by_account_id) values (?,?,?,?,'CONFIRMED','PATIENT_ONLINE','Exam',?,?,30,5,?)", appointment, patient, service, source, Timestamp.from(start), Timestamp.from(start.plusSeconds(1800)), patientAccount);
        jdbc.update("insert into visits (id, patient_profile_id, source, originating_appointment_id, arrived_at, checked_in_at, created_by_account_id) values (?, ?, 'SCHEDULED', ?, now(), now(), ?)", visit, patient, appointment, receptionist);
        jdbc.update("update appointments set status='CHECKED_IN', visit_id=? where id=?", visit, appointment);
        jdbc.update("insert into queue_entries (id,visit_id,stage,status,doctor_profile_id,room_id,clinic_date,queue_number,entered_at,sort_order,called_at) values (?,?,'EXAM',?,?,?,?,1,now(),1,?)", queue, visit, queueStatus, source, room, LocalDate.ofInstant(start, ZoneId.of("Asia/Ho_Chi_Minh")), "CALLED".equals(queueStatus) ? Timestamp.from(Instant.now()) : null);
        return new Fixture(admin, source, target, targetRoom, shift, appointment, visit, queue, start, end);
    }

    private record Fixture(UUID admin, UUID source, UUID target, UUID targetRoom, UUID shift,
            UUID appointment, UUID visit, UUID queue, Instant start, Instant end) { }

    private UUID account(String role) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into accounts (id,normalized_email,account_type,status,created_at,updated_at) values (?,?,?,'ACTIVE',now(),now())", id, id + "@example.test", role);
        return id;
    }
    private UUID doctor(UUID account) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into staff_profiles (is_doctor,id,account_id,display_name,specialties,qualifications,biography,consultation_information) values (true,?,?,'Doctor','','','','')", id, account);
        return id;
    }
}
