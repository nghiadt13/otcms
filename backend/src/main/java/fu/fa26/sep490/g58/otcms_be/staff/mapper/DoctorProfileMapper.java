package fu.fa26.sep490.g58.otcms_be.staff.mapper;

import fu.fa26.sep490.g58.otcms_be.staff.model.DoctorProfile;
import fu.fa26.sep490.g58.otcms_be.staff.model.DoctorWorkShift;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.DoctorAdminResponse;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.DoctorItems;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.DoctorPublicResponse;
import fu.fa26.sep490.g58.otcms_be.staff.model.DoctorPublicDetail;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.DoctorPublicDetailResponse;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.DoctorAvailabilityDayResponse;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.ShiftItems;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.ShiftResponse;
import fu.fa26.sep490.g58.otcms_be.staff.model.entity.StaffProfileJpaEntity;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class DoctorProfileMapper {
    /** Maps a doctor staff profile; display_name holds the doctor full name. */
    public static DoctorProfile toModel(StaffProfileJpaEntity entity) {
        return new DoctorProfile(entity.id(), entity.accountId(), entity.displayName(), entity.photoUrl(),
                entity.workContact(), entity.specialties(), entity.qualifications(), entity.biography(),
                entity.consultationInformation(), entity.publiclyVisible(), entity.acceptingNewBookings(),
                entity.inActiveDirectory());
    }

    /** Builds a new doctor staff profile (is_doctor = true) carrying every field of the domain model. */
    public static StaffProfileJpaEntity toEntity(DoctorProfile profile) {
        StaffProfileJpaEntity entity = new StaffProfileJpaEntity(profile.id(), profile.accountId(),
                profile.fullName(), profile.workContact());
        entity.becomeDoctor(profile.specialties(), profile.qualifications(), profile.biography(),
                profile.consultationInformation(), profile.publiclyVisible());
        entity.updatePhotoUrl(profile.photoUrl());
        entity.updateDirectoryState(profile.publiclyVisible(), profile.acceptingNewBookings(),
                profile.inActiveDirectory());
        return entity;
    }

    public DoctorPublicResponse toPublicResponse(DoctorProfile p) { return new DoctorPublicResponse(p.id(), p.fullName(), p.photoUrl(), p.specialties(), p.qualifications(), p.biography(), p.consultationInformation()); }
    public DoctorPublicDetailResponse toPublicDetailResponse(DoctorPublicDetail detail) {
        var p = detail.profile();
        return new DoctorPublicDetailResponse(p.id(), p.fullName(), p.photoUrl(), p.specialties(), p.qualifications(),
                p.biography(), p.consultationInformation(), detail.availability().stream()
                .map(day -> new DoctorAvailabilityDayResponse(day.date(), day.hasOpenTime())).toList());
    }
    public DoctorAdminResponse toAdminResponse(DoctorProfile p) { return new DoctorAdminResponse(p.id(), p.accountId(), p.fullName(), p.photoUrl(), p.workContact(), p.specialties(), p.qualifications(), p.biography(), p.consultationInformation(), p.publiclyVisible(), p.acceptingNewBookings(), p.inActiveDirectory()); }
    public DoctorItems toItems(List<DoctorProfile> profiles) { return new DoctorItems(profiles.stream().map(this::toPublicResponse).toList()); }
    public ShiftItems toShiftItems(List<DoctorWorkShift> shifts) { return new ShiftItems(shifts.stream().map(s -> new ShiftResponse(s.id(), s.doctorProfileId(), s.startsAt(), s.endsAt(), s.roomId(), s.shiftTemplateId(), s.bookingPublished(), s.originShiftId(), s.segmentStatus(), s.substitute())).toList()); }
}
