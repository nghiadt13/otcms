package fu.fa26.sep490.g58.otcms_be.staff.service.impl;

import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestInterval;
import fu.fa26.sep490.g58.otcms_be.adminrequest.service.AdminRequestService;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffAvailabilityProviderQueryService.AvailabilityProvider;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffAvailabilityProviderQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffDirectoryQueryService.DoctorBookingProfile;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffDirectoryQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffScheduleAvailabilityService.DoctorSchedule;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffScheduleAvailabilityService.Interval;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffScheduleAvailabilityService.TimeRange;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffScheduleAvailabilityService;
import fu.fa26.sep490.g58.otcms_be.staff.model.entity.StaffProfileJpaEntity;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffProfileRepository;
import fu.fa26.sep490.g58.otcms_be.staff.repository.DoctorWorkShiftRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class StaffAvailabilityQueryServiceImpl implements StaffDirectoryQueryService, StaffScheduleAvailabilityService,
        StaffAvailabilityProviderQueryService {
    private final StaffProfileRepository profiles;
    private final DoctorWorkShiftRepository shifts;
    private final AdminRequestService adminRequests;

    public StaffAvailabilityQueryServiceImpl(StaffProfileRepository profiles, DoctorWorkShiftRepository shifts,
            AdminRequestService adminRequests) {
        this.profiles = profiles;
        this.shifts = shifts;
        this.adminRequests = adminRequests;
    }

    @Override
    public List<StaffAvailabilityProviderQueryService.AvailabilityProvider> findAcceptingDoctorsInActiveDirectory() {
        return profiles.findAcceptingDoctors().stream()
                .map(profile -> new StaffAvailabilityProviderQueryService.AvailabilityProvider(
                        profile.id(), profile.displayName(), profile.publiclyVisible()))
                .toList();
    }

    @Override
    public Optional<String> findDoctorDisplayName(UUID doctorProfileId) {
        return profiles.findByIdAndDoctorTrue(doctorProfileId).map(StaffProfileJpaEntity::displayName);
    }

    @Override
    public DoctorBookingProfile findDoctorByAccount(UUID accountId, Instant requestedStart, Instant requestedEnd) {
        if (requestedStart == null || requestedEnd == null || !requestedStart.isBefore(requestedEnd)) {
            throw new IllegalArgumentException("Requested interval must have positive duration");
        }
        Optional<StaffProfileJpaEntity> found = profiles.findByAccountIdAndDoctorTrue(accountId);
        if (found.isEmpty()) {
            return null;
        }
        StaffProfileJpaEntity profile = found.get();
        UUID doctorId = profile.id();
        boolean shiftCovered = shifts.existsByDoctorProfileIdAndStartsAtLessThanEqualAndEndsAtGreaterThanEqual(
                doctorId, requestedStart, requestedEnd);
        return new DoctorBookingProfile(doctorId, profile.publiclyVisible(), profile.acceptingNewBookings(),
                profile.inActiveDirectory(), shiftCovered);
    }

    @Override
    public List<DoctorSchedule> findSchedules(Collection<UUID> doctorProfileIds,
                                               Instant fromInclusive, Instant toExclusive) {
        if (doctorProfileIds == null || doctorProfileIds.isEmpty()
                || doctorProfileIds.stream().anyMatch(id -> id == null)
                || fromInclusive == null || toExclusive == null || !fromInclusive.isBefore(toExclusive)) {
            throw new IllegalArgumentException("Doctor IDs and a positive bounded interval are required");
        }
        List<UUID> doctorIds = doctorProfileIds.stream().distinct().sorted().toList();
        Map<UUID, List<StaffScheduleAvailabilityService.Interval>> shiftsByDoctor = new HashMap<>();
        Map<UUID, List<TimeRange>> unavailableByDoctor = new HashMap<>();
        doctorIds.forEach(id -> shiftsByDoctor.put(id, new ArrayList<>()));
        doctorIds.forEach(id -> unavailableByDoctor.put(id, new ArrayList<>()));
        shifts.findOverlapping(doctorIds, fromInclusive, toExclusive).forEach(shift ->
                shiftsByDoctor.get(shift.doctorProfileId()).add(
                        new StaffScheduleAvailabilityService.Interval(shift.id(), shift.startsAt(), shift.endsAt(),
                                shift.slotDurationMinutesSnapshot(), shift.endBufferMinutesSnapshot(),
                                shift.bookingPublished(), shift.blockedSlotStarts(), shift.slotCadenceAnchorAt())));
        for (AdminRequestInterval unavailable : adminRequests.activeShiftIntervals(doctorIds, fromInclusive, toExclusive)) {
            List<TimeRange> intervals = unavailableByDoctor.get(unavailable.staffProfileId());
            if (intervals != null) intervals.add(new TimeRange(unavailable.startsAt(), unavailable.endsAt()));
        }
        return doctorIds.stream().map(id -> new StaffScheduleAvailabilityService.DoctorSchedule(id,
                        shiftsByDoctor.get(id), unavailableByDoctor.get(id)))
                .sorted(Comparator.comparing(StaffScheduleAvailabilityService.DoctorSchedule::doctorProfileId))
                .toList();
    }

    @Override
    public void lockShiftForBooking(UUID doctorProfileId, Instant startsAt, Instant occupiedUntil) {
        if (doctorProfileId == null || startsAt == null || occupiedUntil == null || !startsAt.isBefore(occupiedUntil)) {
            throw new IllegalArgumentException("A doctor and positive booking interval are required");
        }
        shifts.lockShiftsCovering(doctorProfileId, startsAt, occupiedUntil);
    }

    @Override
    public java.util.Optional<StaffScheduleAvailabilityService.Interval> findShift(UUID doctorProfileId, UUID shiftId) {
        if (doctorProfileId == null || shiftId == null) throw new IllegalArgumentException("Shift identifiers are required");
        if (!profiles.existsByIdAndDoctorTrue(doctorProfileId)) return java.util.Optional.empty();
        return shifts.findForAvailability(shiftId, doctorProfileId)
                .map(shift -> new StaffScheduleAvailabilityService.Interval(shift.id(), shift.startsAt(),
                        shift.endsAt(), shift.slotDurationMinutesSnapshot(), shift.endBufferMinutesSnapshot(),
                        shift.bookingPublished(), shift.blockedSlotStarts(), shift.slotCadenceAnchorAt()));
    }
}
