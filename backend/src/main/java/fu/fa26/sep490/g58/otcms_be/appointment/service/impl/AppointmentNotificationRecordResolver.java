package fu.fa26.sep490.g58.otcms_be.appointment.service.impl;

import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentJpaRepository;
import fu.fa26.sep490.g58.otcms_be.auth.service.*;
import fu.fa26.sep490.g58.otcms_be.staff.service.DoctorProfileIdentityQueryService;
import fu.fa26.sep490.g58.otcms_be.common.security.*;
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationRelatedKind;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationRelatedRecordResolver;
import fu.fa26.sep490.g58.otcms_be.patient.exception.PatientAuthorizationDeniedException;
import fu.fa26.sep490.g58.otcms_be.patient.service.AuthorizePatientProfileService;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class AppointmentNotificationRecordResolver implements NotificationRelatedRecordResolver {
    private final AppointmentJpaRepository records;
    private final PatientProfileDirectory patients;
    private final PatientIdentityDirectory identities;
    private final ReceptionistAccountAccessService receptionists;
    private final DoctorAccountAccessService doctors;
    private final DoctorProfileIdentityQueryService doctorProfiles;
    private AuthorizePatientProfileService patientAuthorization;
    public AppointmentNotificationRecordResolver(AppointmentJpaRepository records, PatientProfileDirectory patients,
            PatientIdentityDirectory identities, ReceptionistAccountAccessService receptionists,
            DoctorAccountAccessService doctors, DoctorProfileIdentityQueryService doctorProfiles) {
        this.records = records; this.patients = patients; this.identities = identities;
        this.receptionists = receptionists; this.doctors = doctors; this.doctorProfiles = doctorProfiles;
    }

    @Autowired(required = false)
    public void setPatientAuthorization(AuthorizePatientProfileService patientAuthorization) {
        this.patientAuthorization = patientAuthorization;
    }
    public NotificationRelatedKind kind() { return NotificationRelatedKind.APPOINTMENT; }
    public boolean available(AuthenticatedAccount actor, UUID id) {
        var record = records.findById(id);
        if (record.isEmpty()) return false;
        return switch (actor.accountRole()) {
            case ADMIN -> true;
            case PATIENT -> isAuthorizedPatient(actor.accountId(), record.get().getPatientProfileId());
            case RECEPTIONIST -> receptionists.isActiveReceptionistAccount(actor.accountId());
            case DOCTOR -> doctors.isActiveDoctorAccount(actor.accountId()) && doctorProfiles.findDoctorProfileId(actor.accountId())
                    .filter(profile -> profile.equals(record.get().getDoctorProfileId())).isPresent();
            default -> false;
        };
    }

    private boolean isAuthorizedPatient(UUID accountId, UUID patientProfileId) {
        if (!identities.isActivePatient(accountId)) return false;
        if (patientAuthorization != null) {
            try {
                patientAuthorization.authorize(accountId, patientProfileId);
                return true;
            } catch (PatientAuthorizationDeniedException denied) {
                return false;
            }
        }
        return patients.findPatientProfile(accountId).filter(profile -> profile.equals(patientProfileId)).isPresent();
    }
}
