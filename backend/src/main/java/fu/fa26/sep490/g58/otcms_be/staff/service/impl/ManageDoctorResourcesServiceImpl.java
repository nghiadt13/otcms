package fu.fa26.sep490.g58.otcms_be.staff.service.impl;

import fu.fa26.sep490.g58.otcms_be.adminrequest.service.AdminRequestService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentMutationImpactService;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditEntry;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.common.model.AdminMutationImpact;
import fu.fa26.sep490.g58.otcms_be.common.exception.ResourceMutationBlockedException;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitMutationImpactService;
import fu.fa26.sep490.g58.otcms_be.visit.service.ManageVisitRoomService;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.staff.exception.DoctorProfileException;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.DoctorIntervalResponse;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.DutyTransferPreview;
import fu.fa26.sep490.g58.otcms_be.staff.model.DoctorProfile;
import fu.fa26.sep490.g58.otcms_be.staff.mapper.DoctorProfileMapper;
import fu.fa26.sep490.g58.otcms_be.staff.model.entity.DoctorWorkShiftJpaEntity;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffProfileRepository;
import fu.fa26.sep490.g58.otcms_be.staff.repository.DoctorWorkShiftRepository;
import fu.fa26.sep490.g58.otcms_be.staff.service.DoctorProfileIdentityQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.service.ManageDoctorResourcesService;
import fu.fa26.sep490.g58.otcms_be.staff.service.ShiftTemplateService;
import fu.fa26.sep490.g58.otcms_be.staff.exception.ShiftTemplateException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ManageDoctorResourcesServiceImpl implements ManageDoctorResourcesService {
    private static final Duration MAX_SHIFT_LENGTH = Duration.ofHours(24);
    private static final Duration MAX_SHIFT_LEAD = Duration.ofDays(400);
    private final StaffProfileRepository profiles;
    private final DoctorWorkShiftRepository shifts;
    private final DoctorProfileIdentityQueryService identity;
    private final AuditLogWriter auditLogs;
    private final AppointmentMutationImpactService appointments;
    private final VisitMutationImpactService visits;
    private final CoordinationGuardService guard;
    private final Clock clock;
    private final ManageVisitRoomService rooms;
    private final ShiftTemplateService templates;
    private final AppointmentBookingProperties bookingProperties;
    private final DoctorDutyTransferCoordinator dutyTransfers;
    private final AdminRequestService adminRequests;
    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    @Autowired
    public ManageDoctorResourcesServiceImpl(StaffProfileRepository profiles, DoctorWorkShiftRepository shifts,
            DoctorProfileIdentityQueryService identity, AuditLogWriter auditLogs,
            AppointmentMutationImpactService appointments, VisitMutationImpactService visits,
            CoordinationGuardService guard, Clock clock, ManageVisitRoomService rooms, ShiftTemplateService templates,
            AppointmentBookingProperties bookingProperties, DoctorDutyTransferCoordinator dutyTransfers,
            AdminRequestService adminRequests) {
        this.profiles=profiles; this.shifts=shifts; this.identity=identity; this.auditLogs=auditLogs;
        this.appointments=appointments; this.visits=visits; this.guard=guard; this.clock=clock;
        this.rooms=rooms; this.templates=templates; this.bookingProperties=bookingProperties;
        this.dutyTransfers=dutyTransfers; this.adminRequests=adminRequests;
    }

    public ManageDoctorResourcesServiceImpl(StaffProfileRepository profiles, DoctorWorkShiftRepository shifts,
            DoctorProfileIdentityQueryService identity, AuditLogWriter auditLogs,
            AppointmentMutationImpactService appointments, VisitMutationImpactService visits,
            CoordinationGuardService guard, Clock clock, ManageVisitRoomService rooms, ShiftTemplateService templates,
            AppointmentBookingProperties bookingProperties, DoctorDutyTransferCoordinator dutyTransfers) {
        this(profiles, shifts, identity, auditLogs, appointments, visits, guard, clock, rooms, templates,
                bookingProperties, dutyTransfers, null);
    }

    public ManageDoctorResourcesServiceImpl(StaffProfileRepository profiles, DoctorWorkShiftRepository shifts,
            DoctorProfileIdentityQueryService identity, AuditLogWriter auditLogs,
            AppointmentMutationImpactService appointments, VisitMutationImpactService visits,
            CoordinationGuardService guard, Clock clock, ManageVisitRoomService rooms, ShiftTemplateService templates,
            AppointmentBookingProperties bookingProperties) {
        this(profiles, shifts, identity, auditLogs, appointments, visits, guard, clock, rooms, templates,
                bookingProperties, null);
    }

    public ManageDoctorResourcesServiceImpl(StaffProfileRepository profiles, DoctorWorkShiftRepository shifts,
            DoctorProfileIdentityQueryService identity, AuditLogWriter auditLogs,
            AppointmentMutationImpactService appointments, VisitMutationImpactService visits,
            CoordinationGuardService guard, Clock clock, ManageVisitRoomService rooms, ShiftTemplateService templates) {
        this(profiles, shifts, identity, auditLogs, appointments, visits, guard, clock, rooms, templates, null);
    }

    public ManageDoctorResourcesServiceImpl(StaffProfileRepository profiles, DoctorWorkShiftRepository shifts,
            DoctorProfileIdentityQueryService identity, AuditLogWriter auditLogs,
            AppointmentMutationImpactService appointments, VisitMutationImpactService visits,
            CoordinationGuardService guard, Clock clock, ManageVisitRoomService rooms) {
        this(profiles, shifts, identity, auditLogs, appointments, visits, guard, clock, rooms, null);
    }

    public ManageDoctorResourcesServiceImpl(StaffProfileRepository profiles, DoctorWorkShiftRepository shifts,
            DoctorProfileIdentityQueryService identity, AuditLogWriter auditLogs,
            AppointmentMutationImpactService appointments, VisitMutationImpactService visits,
            CoordinationGuardService guard, Clock clock) {
        this(profiles, shifts, identity, auditLogs, appointments, visits, guard, clock, null, null);
    }

    public DoctorIntervalResponse createShift(UUID doctorId, Instant startsAt, Instant endsAt,
            AuthenticatedAccount actor, String correlationId) {
        return createShift(doctorId, startsAt, endsAt, null, actor, correlationId);
    }

    public DoctorIntervalResponse updateShift(UUID doctorId, UUID shiftId, Instant startsAt, Instant endsAt,
            AuthenticatedAccount actor, String correlationId) {
        return updateShift(doctorId, shiftId, startsAt, endsAt, null, actor, correlationId);
    }

    @Override @Transactional
    public DoctorIntervalResponse createShift(UUID doctorId, Instant startsAt, Instant endsAt, UUID roomId, AuthenticatedAccount actor, String correlationId) {
        return createShift(doctorId, startsAt, endsAt, roomId, null, actor, correlationId);
    }

    @Override @Transactional
    public DoctorIntervalResponse createShift(UUID doctorId, Instant startsAt, Instant endsAt, UUID roomId,
            UUID shiftTemplateId, AuthenticatedAccount actor, String correlationId) {
        Instant resolvedStartsAt = startsAt;
        Instant resolvedEndsAt = endsAt;
        validateIds(doctorId, actor, correlationId);
        if (shiftTemplateId != null && resolvedStartsAt == null) throw invalid();
        if (shiftTemplateId == null) validate(doctorId, resolvedStartsAt, resolvedEndsAt, actor, correlationId);
        guard.acquire(); requireDoctor(doctorId);
        ShiftTemplateService.AssignmentSnapshot template = resolveTemplate(shiftTemplateId, false);
        if (template != null) {
            LocalDate date = resolvedStartsAt.atZone(CLINIC_ZONE).toLocalDate();
            resolvedStartsAt = template.startsAt(date, CLINIC_ZONE);
            resolvedEndsAt = template.endsAt(date, CLINIC_ZONE);
        }
        final Instant shiftStart = resolvedStartsAt;
        final Instant shiftEnd = resolvedEndsAt;
        validate(doctorId, shiftStart, shiftEnd, actor, correlationId);
        validateDoctorRoom(roomId);
        ensureRoomAvailable(roomId, shiftStart, shiftEnd, null);
        ensureDoctorAvailable(doctorId, shiftStart, shiftEnd);
        var existing = shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(doctorId);
        if (existing.stream().anyMatch(s -> overlaps(shiftStart, shiftEnd, s.startsAt(), s.endsAt())))
            throw new DoctorProfileException("DOCTOR_SHIFT_OVERLAP");
        UUID id = UUID.randomUUID();
        var saved = shifts.save(new DoctorWorkShiftJpaEntity(id, doctorId, shiftStart, shiftEnd, roomId,
                template == null ? null : template.id(), template == null ? null : template.slotDurationMinutes(),
                template == null ? null : template.endBufferMinutes()));
        audit(doctorId, actor.accountId(), "WORK_SHIFT", id, "CREATED", null, intervalJson(shiftStart, shiftEnd), correlationId);
        return response(saved);
    }

    @Override @Transactional
    public void deleteShift(UUID doctorId, UUID shiftId, AuthenticatedAccount actor, String correlationId) {
        validateIds(doctorId, actor, correlationId); if (shiftId == null) throw invalid();
        guard.acquire(); requireDoctor(doctorId);
        var shift = shifts.findByIdAndDoctorProfileId(shiftId, doctorId).orElseThrow(() -> new DoctorProfileException("DOCTOR_SHIFT_NOT_FOUND"));
        requireFuture(shift.startsAt());
        var other = shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(doctorId).stream().filter(s -> !s.id().equals(shiftId)).toList();
        AdminMutationImpact impact = shiftImpact(doctorId, shiftId, shift.startsAt(), shift.endsAt(), null, null, other);
        if (impact.isBlocked()) throw new ResourceMutationBlockedException(impact);
        shifts.delete(shift);
        audit(doctorId, actor.accountId(), "WORK_SHIFT", shiftId, "DELETED", intervalJson(shift.startsAt(), shift.endsAt()), Map.of(), correlationId);
    }

    @Override @Transactional
    public DoctorIntervalResponse updateShift(UUID doctorId, UUID shiftId, Instant startsAt, Instant endsAt, UUID roomId,
            AuthenticatedAccount actor, String correlationId) {
        return updateShift(doctorId, shiftId, startsAt, endsAt, roomId, null, actor, correlationId);
    }

    @Override @Transactional
    public DoctorIntervalResponse updateShift(UUID doctorId, UUID shiftId, Instant startsAt, Instant endsAt, UUID roomId,
            UUID shiftTemplateId, AuthenticatedAccount actor, String correlationId) {
        Instant resolvedStartsAt = startsAt;
        Instant resolvedEndsAt = endsAt;
        if (shiftId == null) throw invalid();
        guard.acquire(); requireDoctor(doctorId);
        var shift = shifts.findByIdAndDoctorProfileId(shiftId, doctorId)
                .orElseThrow(() -> new DoctorProfileException("DOCTOR_SHIFT_NOT_FOUND"));
        requireFuture(shift.startsAt());
        boolean keepExistingTemplate = shiftTemplateId != null && shiftTemplateId.equals(shift.shiftTemplateId());
        ShiftTemplateService.AssignmentSnapshot template = keepExistingTemplate ? null : resolveTemplate(shiftTemplateId, false);
        if (template != null) {
            validateIds(doctorId, actor, correlationId);
            if (resolvedStartsAt == null) throw invalid();
            LocalDate date = resolvedStartsAt.atZone(CLINIC_ZONE).toLocalDate();
            resolvedStartsAt = template.startsAt(date, CLINIC_ZONE);
            resolvedEndsAt = template.endsAt(date, CLINIC_ZONE);
        }
        final Instant shiftStart = resolvedStartsAt;
        final Instant shiftEnd = resolvedEndsAt;
        validate(doctorId, shiftStart, shiftEnd, actor, correlationId);
        validateDoctorRoom(roomId);
        ensureRoomAvailable(roomId, shiftStart, shiftEnd, shiftId);
        ensureDoctorAvailable(doctorId, shiftStart, shiftEnd);
        var other=shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(doctorId).stream().filter(s -> !s.id().equals(shiftId)).toList();
        if (other.stream().anyMatch(s -> overlaps(shiftStart, shiftEnd, s.startsAt(), s.endsAt())))
            throw new DoctorProfileException("DOCTOR_SHIFT_OVERLAP");
        if (shift.hasBlockedSlots()) throw new DoctorProfileException("DOCTOR_SHIFT_HAS_LOCKED_SLOTS");
        AdminMutationImpact impact = shiftImpact(doctorId, shiftId, shift.startsAt(), shift.endsAt(), shiftStart, shiftEnd, other);
        if (impact.isBlocked()) throw new ResourceMutationBlockedException(impact);
        var before=intervalJson(shift.startsAt(), shift.endsAt());
        shift.updateInterval(shiftStart, shiftEnd, roomId,
                keepExistingTemplate ? shift.shiftTemplateId() : template == null ? null : template.id(),
                keepExistingTemplate ? shift.slotDurationMinutesSnapshot() : template == null ? null : template.slotDurationMinutes(),
                keepExistingTemplate ? shift.endBufferMinutesSnapshot() : template == null ? null : template.endBufferMinutes(),
                null);
        var saved=shifts.save(shift);
        audit(doctorId, actor.accountId(), "WORK_SHIFT", shiftId, "UPDATED", before, intervalJson(shiftStart, shiftEnd), correlationId);
        return response(saved);
    }

    @Override @Transactional
    public DoctorIntervalResponse publishShift(UUID doctorId, UUID shiftId, AuthenticatedAccount actor,
            String correlationId) {
        validateIds(doctorId, actor, correlationId);
        if (shiftId == null) throw invalid();
        guard.acquire();
        requireDoctor(doctorId);
        var shift = shifts.findByIdAndDoctorProfileId(shiftId, doctorId)
                .orElseThrow(() -> new DoctorProfileException("DOCTOR_SHIFT_NOT_FOUND"));
        requireNotEnded(shift.endsAt());
        boolean changed = shift.publishBooking(clock.instant());
        if (changed) {
            audit(doctorId, actor.accountId(), "WORK_SHIFT", shiftId, "SHIFT_PUBLISHED",
                    Map.of("bookingPublished", false), Map.of("bookingPublished", true), correlationId);
        }
        return response(shift);
    }

    @Override @Transactional
    public void lockSlot(UUID doctorId, UUID shiftId, Instant slotStart, AuthenticatedAccount actor,
            String correlationId) {
        validateSlotMutation(doctorId, shiftId, slotStart, actor, correlationId);
        guard.acquire();
        requireDoctor(doctorId);
        var shift = shifts.findByIdAndDoctorProfileId(shiftId, doctorId)
                .orElseThrow(() -> new DoctorProfileException("DOCTOR_SHIFT_NOT_FOUND"));
        requireNotEnded(shift.endsAt());
        if (!shift.bookingPublished()) throw new DoctorProfileException("DOCTOR_SHIFT_NOT_PUBLISHED");
        Instant slotEnd = validateSlotOnShift(shift, slotStart);
        if (shift.blockedSlotStarts().contains(slotStart)) return;
        boolean bookingOverlap = appointments.findProtectedBookingIntervals(doctorId).stream()
                .anyMatch(booking -> overlaps(slotStart, slotEnd, booking.startsAt(), booking.occupiedUntil()));
        boolean careOverlap = visits.countActiveCareOverlapping(doctorId, slotStart, slotEnd) > 0;
        if (bookingOverlap || careOverlap) throw new DoctorProfileException("DOCTOR_SLOT_LOCK_BLOCKED");
        var before = slotState(shift);
        if (shift.blockSlot(slotStart)) {
            audit(doctorId, actor.accountId(), "WORK_SHIFT", shiftId, "SLOT_LOCKED", before,
                    slotState(shift), correlationId);
        }
    }

    @Override @Transactional
    public void unlockSlot(UUID doctorId, UUID shiftId, Instant slotStart, AuthenticatedAccount actor,
            String correlationId) {
        validateSlotMutation(doctorId, shiftId, slotStart, actor, correlationId);
        guard.acquire();
        requireDoctor(doctorId);
        var shift = shifts.findByIdAndDoctorProfileId(shiftId, doctorId)
                .orElseThrow(() -> new DoctorProfileException("DOCTOR_SHIFT_NOT_FOUND"));
        requireNotEnded(shift.endsAt());
        validateSlotOnShift(shift, slotStart);
        if (!shift.blockedSlotStarts().contains(slotStart)) return;
        var before = slotState(shift);
        if (shift.unblockSlot(slotStart)) {
            audit(doctorId, actor.accountId(), "WORK_SHIFT", shiftId, "SLOT_UNLOCKED", before,
                    slotState(shift), correlationId);
        }
    }

    @Override @Transactional
    public void cancelDutySlot(UUID doctorId, UUID shiftId, Instant startsAt, Instant endsAt,
            AuthenticatedAccount actor, String correlationId) {
        mutateDutySlot(doctorId, shiftId, startsAt, endsAt, null, actor, correlationId);
    }

    @Override @Transactional
    public void reassignDutySlot(UUID doctorId, UUID shiftId, Instant startsAt, Instant endsAt,
            UUID targetDoctorId, AuthenticatedAccount actor, String correlationId) {
        if (targetDoctorId == null || targetDoctorId.equals(doctorId)) throw invalid();
        mutateDutySlot(doctorId, shiftId, startsAt, endsAt, targetDoctorId, actor, correlationId);
    }

    @Override @Transactional
    public fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.DutyTransferPreview previewDutyTransfer(
            UUID doctorId, UUID shiftId, Instant startsAt, Instant endsAt, UUID targetDoctorId,
            AuthenticatedAccount actor, String correlationId) {
        validateIds(doctorId, actor, correlationId);
        if (targetDoctorId == null || targetDoctorId.equals(doctorId) || shiftId == null
                || startsAt == null || endsAt == null || !startsAt.isBefore(endsAt)) throw invalid();
        guard.acquire();
        requireDoctor(doctorId);
        var target = profiles.findByIdAndDoctorTrue(targetDoctorId)
                .orElseThrow(() -> new DoctorProfileException("DOCTOR_PROFILE_NOT_FOUND"));
        if (!"ACTIVE".equals(target.status())) throw new DoctorProfileException("DOCTOR_PROFILE_NOT_FOUND");
        var shift = shifts.findByIdAndDoctorProfileId(shiftId, doctorId)
                .orElseThrow(() -> new DoctorProfileException("DOCTOR_SHIFT_NOT_FOUND"));
        Instant effectiveStart = requireDutySlot(shift, startsAt, endsAt);
        if (dutyTransfers == null) throw new DoctorProfileException("DEPENDENCY_UNAVAILABLE");
        return dutyTransfers.plan(shift, targetDoctorId, effectiveStart, endsAt).preview();
    }

    private void mutateDutySlot(UUID doctorId, UUID shiftId, Instant startsAt, Instant endsAt,
            UUID targetDoctorId, AuthenticatedAccount actor, String correlationId) {
        validateIds(doctorId, actor, correlationId);
        if (shiftId == null || startsAt == null || endsAt == null || !startsAt.isBefore(endsAt)) throw invalid();
        guard.acquire();
        requireDoctor(doctorId);
        var shift = shifts.findByIdAndDoctorProfileId(shiftId, doctorId)
                .orElseThrow(() -> new DoctorProfileException("DOCTOR_SHIFT_NOT_FOUND"));
        Instant effectiveStart = requireDutySlot(shift, startsAt, endsAt);

        if (targetDoctorId != null) {
            var target = profiles.findByIdAndDoctorTrue(targetDoctorId)
                    .orElseThrow(() -> new DoctorProfileException("DOCTOR_PROFILE_NOT_FOUND"));
            if (!"ACTIVE".equals(target.status())) throw new DoctorProfileException("DOCTOR_PROFILE_NOT_FOUND");
        }

        Instant cadenceAnchor = shift.slotCadenceAnchorAt() == null ? shift.startsAt() : shift.slotCadenceAnchorAt();
        var segments = new java.util.ArrayList<DoctorWorkShiftJpaEntity>();
        if (shift.startsAt().isBefore(effectiveStart)) {
            segments.add(shift.copySegment(shift.id(), doctorId, shift.startsAt(), effectiveStart, cadenceAnchor));
        }
        if (endsAt.isBefore(shift.endsAt())) {
            segments.add(shift.copySegment(UUID.randomUUID(), doctorId, endsAt, shift.endsAt(), cadenceAnchor));
        }

        var remaining = new java.util.ArrayList<>(shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(doctorId)
                .stream().filter(item -> !item.id().equals(shiftId)).toList());
        remaining.addAll(segments);
        DoctorDutyTransferCoordinator.Plan transferPlan = null;
        if (targetDoctorId == null || dutyTransfers == null) {
            AdminMutationImpact impact = shiftImpact(doctorId, shiftId, effectiveStart, endsAt, null, null, remaining);
            if (impact.isBlocked()) throw new ResourceMutationBlockedException(impact);
        } else {
            transferPlan = dutyTransfers.plan(shift, targetDoctorId, effectiveStart, endsAt);
            if (!transferPlan.preview().canConfirm()) {
                String blockedReason = transferPlan.preview().items().stream()
                        .filter(item -> "BLOCKED".equals(item.disposition()) && item.reason() != null
                                && !item.reason().isBlank())
                        .map(DutyTransferPreview.Item::reason)
                        .findFirst()
                        .orElse("Không thể chuyển khung trực vì còn vướng mắc cần xử lý trước.");
                throw new DoctorProfileException("DOCTOR_DUTY_TRANSFER_BLOCKED", blockedReason);
            }
        }

        if (targetDoctorId != null) {
            requireDoctor(targetDoctorId);
            if (transferPlan == null) {
                if (shift.roomId() != null) ensureRoomAvailable(shift.roomId(), effectiveStart, endsAt, shiftId);
                boolean doctorOverlap = shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(targetDoctorId).stream()
                        .anyMatch(other -> overlaps(effectiveStart, endsAt, other.startsAt(), other.endsAt()));
                if (doctorOverlap) throw new DoctorProfileException("DOCTOR_SHIFT_OVERLAP");
            }
        }

        if (segments.isEmpty()) {
            if (targetDoctorId == null || (transferPlan != null && transferPlan.existingShift())) {
                shift.cancel(effectiveStart);
                shifts.saveAndFlush(shift);
            } else {
                shift.reassignTo(targetDoctorId);
                shifts.saveAndFlush(shift);
            }
        } else {
            var cancelled = targetDoctorId == null
                    ? shift.copySegment(UUID.randomUUID(), doctorId, effectiveStart, endsAt, cadenceAnchor) : null;
            if (cancelled != null) cancelled.cancel(effectiveStart);
            var first = segments.get(0);
            shift.updateInterval(first.startsAt(), first.endsAt(), first.roomId(), first.shiftTemplateId(),
                    first.slotDurationMinutesSnapshot(), first.endBufferMinutesSnapshot(), cadenceAnchor);
            shifts.saveAndFlush(shift);
            for (int i = 1; i < segments.size(); i++) shifts.saveAndFlush(segments.get(i));
            if (cancelled != null) shifts.saveAndFlush(cancelled);
            if (targetDoctorId != null && (transferPlan == null || !transferPlan.existingShift())) {
                Instant targetCadenceAnchor = startsAt.isBefore(effectiveStart)
                        ? nextCadenceBoundary(cadenceAnchor, effectiveStart,
                                shift.slotDurationMinutesSnapshot() == null
                                        ? defaultSlotIntervalMinutes() : shift.slotDurationMinutesSnapshot())
                        : effectiveStart;
                var reassigned = shift.copySegment(UUID.randomUUID(), targetDoctorId, effectiveStart, endsAt,
                        targetCadenceAnchor);
                reassigned.markSubstitute();
                reassigned.clearBlockedSlots();
                shifts.saveAndFlush(reassigned);
            }
        }

        if (transferPlan != null) dutyTransfers.transfer(transferPlan, doctorId, targetDoctorId,
                actor.accountId(), correlationId, effectiveStart, endsAt);

        audit(doctorId, actor.accountId(), "WORK_SHIFT", shiftId,
                targetDoctorId == null ? "SLOT_CANCELLED" : "SLOT_REASSIGNED",
                Map.of("startsAt", startsAt.toString(), "endsAt", endsAt.toString()),
                targetDoctorId == null ? Map.of("cancelled", true)
                        : Map.of("targetDoctorId", targetDoctorId.toString()), correlationId);
    }

    private Instant requireDutySlot(DoctorWorkShiftJpaEntity shift, Instant startsAt, Instant endsAt) {
        Instant now = clock.instant();
        if (!endsAt.isAfter(now) || startsAt.isBefore(shift.startsAt()) || endsAt.isAfter(shift.endsAt()))
            throw new DoctorProfileException("DOCTOR_RESOURCE_IN_PAST");
        Duration offset = Duration.between(shift.startsAt(), startsAt);
        Instant expectedEnd = startsAt.plus(Duration.ofHours(1));
        if (expectedEnd.isAfter(shift.endsAt())) expectedEnd = shift.endsAt();
        if (offset.isNegative() || !offset.minusHours(offset.toHours()).isZero() || !expectedEnd.equals(endsAt)) throw invalid();
        return startsAt.isBefore(now) ? now : startsAt;
    }

    private Instant nextCadenceBoundary(Instant anchor, Instant at, int durationMinutes) {
        long elapsedMinutes = Duration.between(anchor, at).toMinutes();
        long nextIndex = Math.floorDiv(elapsedMinutes, durationMinutes) + 1;
        return anchor.plus(Duration.ofMinutes(nextIndex * durationMinutes));
    }

    private void validateSlotMutation(UUID doctorId, UUID shiftId, Instant slotStart, AuthenticatedAccount actor,
            String correlationId) {
        validateIds(doctorId, actor, correlationId);
        if (shiftId == null || slotStart == null) throw invalid();
    }

    private Instant validateSlotOnShift(DoctorWorkShiftJpaEntity shift, Instant slotStart) {
        int duration = shift.slotDurationMinutesSnapshot() == null
                ? defaultSlotIntervalMinutes() : shift.slotDurationMinutesSnapshot();
        int endBuffer = shift.endBufferMinutesSnapshot() == null
                ? defaultEndBufferMinutes() : shift.endBufferMinutesSnapshot();
        Instant cadenceAnchor = shift.slotCadenceAnchorAt() == null ? shift.startsAt() : shift.slotCadenceAnchorAt();
        long elapsedSeconds = Duration.between(cadenceAnchor, slotStart).getSeconds();
        Instant slotEnd = slotStart.plus(Duration.ofMinutes(duration));
        Instant bookableUntil = shift.endsAt().minus(Duration.ofMinutes(endBuffer));
        if (elapsedSeconds < 0 || Duration.between(shift.startsAt(), slotStart).getNano() != 0
                || elapsedSeconds % (duration * 60L) != 0 || slotStart.isBefore(clock.instant())
                || !slotStart.isBefore(bookableUntil) || slotEnd.isAfter(shift.endsAt())) {
            throw new DoctorProfileException("DOCTOR_SLOT_UNAVAILABLE");
        }
        return slotEnd;
    }

    private int defaultSlotIntervalMinutes() {
        return bookingProperties == null ? 15 : bookingProperties.slotIntervalMinutes();
    }

    private int defaultEndBufferMinutes() {
        return bookingProperties == null ? 30 : bookingProperties.defaultEndBufferMinutes();
    }

    private Map<String, Object> slotState(DoctorWorkShiftJpaEntity shift) {
        return Map.of("bookingPublished", shift.bookingPublished(), "blockedSlotStarts", shift.blockedSlotStarts());
    }

    private ShiftTemplateService.AssignmentSnapshot resolveTemplate(UUID templateId, boolean includeInactive) {
        if (templateId == null) return null;
        if (templates == null) throw new ShiftTemplateException(ShiftTemplateException.Reason.NOT_FOUND);
        return templates.findForAssignment(templateId, includeInactive)
                .orElseThrow(() -> new ShiftTemplateException(ShiftTemplateException.Reason.NOT_FOUND));
    }

    private DoctorIntervalResponse response(DoctorWorkShiftJpaEntity shift) {
        return new DoctorIntervalResponse(shift.id(), shift.doctorProfileId(), shift.startsAt(), shift.endsAt(),
                shift.roomId(), shift.shiftTemplateId(), shift.bookingPublished(), shift.isSubstitute());
    }


    @Override @Transactional
    public DoctorProfile updateDirectoryState(UUID doctorId, boolean publiclyVisible, boolean acceptingNewBookings,
            boolean inActiveDirectory, AuthenticatedAccount actor, String correlationId) {
        validateIds(doctorId, actor, correlationId); guard.acquire();
        var profile = profiles.findByIdAndDoctorTrue(doctorId)
                .orElseThrow(() -> new DoctorProfileException("DOCTOR_PROFILE_NOT_FOUND"));
        var before = directoryState(profile.publiclyVisible(), profile.acceptingNewBookings(), profile.inActiveDirectory());
        profile.updateDirectoryState(publiclyVisible, acceptingNewBookings, inActiveDirectory);
        var after = directoryState(publiclyVisible, acceptingNewBookings, inActiveDirectory);
        // before/after are Maps so audit_logs stores jsonb objects, as the old staff_resource_audits rows did.
        // The correlation id comes from the request MDC (CorrelationIdFilter), which AuditLogWriter records.
        auditLogs.record(AuditEntry.builder("staff_resource_audits", "STAFF_PROFILE", "UPDATE_STAFF_PROFILE",
                        "DOCTOR_PROFILE")
                .entityId(doctorId).recordLabel(profile.displayName()).actorAccountId(actor.accountId())
                .beforeState(before).afterState(after).build());
        return DoctorProfileMapper.toModel(profiles.save(profile));
    }

    @Override @Transactional
    public AdminMutationImpact assessImpact(UUID doctorId, String resourceType, UUID resourceId,
            Instant startsAt, Instant endsAt, AuthenticatedAccount actor) {
        if (actor == null || actor.accountRole() != AccountRole.ADMIN || actor.accountId() == null)
            throw new DoctorProfileException("ACCESS_DENIED");
        if (doctorId == null || startsAt == null || endsAt == null || !startsAt.isBefore(endsAt)
                || !"SHIFT".equals(resourceType)) throw invalid();
        guard.acquire(); requireDoctor(doctorId);
        var allShifts = shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(doctorId);
        var targetShift = resourceId == null ? null : allShifts.stream().filter(s -> s.id().equals(resourceId)).findFirst().orElse(null);
        var other = allShifts.stream().filter(s -> resourceId == null || !s.id().equals(resourceId)).toList();
        return shiftImpact(doctorId, resourceId,
                targetShift == null ? null : targetShift.startsAt(),
                targetShift == null ? null : targetShift.endsAt(),
                startsAt, endsAt, other);
    }

    private AdminMutationImpact shiftImpact(UUID doctorId, UUID resourceId,
            Instant originalStartsAt, Instant originalEndsAt,
            Instant startsAt, Instant endsAt,
            java.util.List<DoctorWorkShiftJpaEntity> remainingShifts) {
        try {
            long bookings = appointments.findProtectedBookingIntervals(doctorId).stream()
                    .filter(b -> (originalStartsAt == null || overlaps(originalStartsAt, originalEndsAt, b.startsAt(), b.occupiedUntil()))
                            && (startsAt == null || !covers(startsAt, endsAt, b.startsAt(), b.occupiedUntil()))
                            && remainingShifts.stream().noneMatch(s -> covers(s.startsAt(), s.endsAt(), b.startsAt(), b.occupiedUntil())))
                    .count();
            boolean care = visits.findActiveCareIntervals(doctorId).stream()
                    .anyMatch(c -> (originalStartsAt == null || overlaps(originalStartsAt, originalEndsAt, c.startsAt(), c.endsAt()))
                            && (startsAt == null || !covers(startsAt, endsAt, c.startsAt(), c.endsAt()))
                            && remainingShifts.stream().noneMatch(s -> covers(s.startsAt(), s.endsAt(), c.startsAt(), c.endsAt())));
            return new AdminMutationImpact("WORK_SHIFT", resourceId, bookings > 0 || care, bookings, care);
        } catch (RuntimeException failure) {
            throw new DoctorProfileException("DEPENDENCY_UNAVAILABLE", failure);
        }
    }

    private void requireDoctor(UUID doctorId) {
        if (!profiles.existsByIdAndDoctorTrue(doctorId)) throw new DoctorProfileException("DOCTOR_PROFILE_NOT_FOUND");
    }
    private static Map<String, Object> directoryState(boolean publiclyVisible, boolean acceptingNewBookings,
            boolean inActiveDirectory) {
        return Map.of("publiclyVisible", publiclyVisible, "acceptingNewBookings", acceptingNewBookings,
                "inActiveDirectory", inActiveDirectory);
    }
    private void validateDoctorRoom(UUID roomId) {
        if (roomId == null) return; // Keep older doctor-schedule callers compatible.
        if (rooms == null) return;
        var room = rooms.get(roomId);
        if (!room.active() || !"EXAMINATION".equals(room.type())) throw invalid();
    }
    private void ensureRoomAvailable(UUID roomId, Instant startsAt, Instant endsAt, UUID ignoreId) {
        if (roomId != null && shifts.existsRoomOverlap(roomId, startsAt, endsAt, ignoreId))
            throw new DoctorProfileException("DOCTOR_SHIFT_OVERLAP");
    }
    private boolean covers(Instant from, Instant to, Instant bookingFrom, Instant bookingTo) {
        return !from.isAfter(bookingFrom) && !to.isBefore(bookingTo);
    }
    private boolean overlaps(Instant startA, Instant endA, Instant startB, Instant endB) {
        return startA.isBefore(endB) && endA.isAfter(startB);
    }
    private void audit(UUID doctorId, UUID actorId, String type, UUID resourceId, String action,
            Map<String, Object> before, Map<String, Object> after, String correlationId) {
        String name = identity.findDoctorNames(java.util.List.of(doctorId)).get(doctorId);
        String mdcKey = fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter.MDC_KEY;
        String previous = org.slf4j.MDC.get(mdcKey);
        try {
            if (correlationId == null) org.slf4j.MDC.remove(mdcKey);
            else org.slf4j.MDC.put(mdcKey, correlationId);
            auditLogs.record(AuditEntry.builder("staff_resource_audits", "STAFF_SHIFT",
                            switch (action) {
                                case "CREATED" -> "CREATE_STAFF_SHIFT";
                                case "DELETED" -> "CANCEL_STAFF_SHIFT";
                                case "SHIFT_PUBLISHED" -> "PUBLISH_DOCTOR_SHIFT";
                                case "SLOT_LOCKED" -> "LOCK_APPOINTMENT_SLOT";
                                case "SLOT_UNLOCKED" -> "UNLOCK_APPOINTMENT_SLOT";
                                case "SLOT_CANCELLED" -> "CANCEL_STAFF_SHIFT_SLOT";
                                case "SLOT_REASSIGNED" -> "REASSIGN_STAFF_SHIFT_SLOT";
                                default -> "UPDATE_STAFF_SHIFT";
                            }, "WORK_SHIFT")
                    .entityId(resourceId).recordLabel(name == null ? resourceId.toString() : name)
                    .actorAccountId(actorId).beforeState(before).afterState(after).occurredAt(clock.instant()).build());
        } finally {
            if (previous == null) org.slf4j.MDC.remove(mdcKey);
            else org.slf4j.MDC.put(mdcKey, previous);
        }
    }
    private Map<String, Object> intervalJson(Instant startsAt, Instant endsAt) {
        return Map.of("startsAt", startsAt.toString(), "endsAt", endsAt.toString());
    }
    private void validate(UUID doctorId, Instant startsAt, Instant endsAt, AuthenticatedAccount actor, String correlationId) {
        validateIds(doctorId, actor, correlationId);
        if (startsAt == null || endsAt == null || !startsAt.isBefore(endsAt)) throw invalid();
        requireFuture(startsAt);
        // Sanity bounds: a shift is at most one day and starts within about a year, so absurd instants
        // can never reach the database timestamp range.
        if (Duration.between(startsAt, endsAt).compareTo(MAX_SHIFT_LENGTH) > 0
                || startsAt.isAfter(clock.instant().plus(MAX_SHIFT_LEAD))) throw invalid();
    }
    private void validateIds(UUID doctorId, AuthenticatedAccount actor, String correlationId) {
        if (doctorId == null || actor == null || actor.accountId() == null || actor.accountRole() != AccountRole.ADMIN
                || correlationId == null || correlationId.isBlank() || correlationId.length() > 128)
            throw new DoctorProfileException("ACCESS_DENIED");
    }
    private void requireFuture(Instant startsAt) {
        if (startsAt.isBefore(clock.instant())) throw new DoctorProfileException("DOCTOR_RESOURCE_IN_PAST");
    }
    private void requireNotEnded(Instant endsAt) {
        if (!endsAt.isAfter(clock.instant())) throw new DoctorProfileException("DOCTOR_RESOURCE_IN_PAST");
    }
    private void ensureDoctorAvailable(UUID doctorId, Instant startsAt, Instant endsAt) {
        if (adminRequests != null && !adminRequests.activeShiftIntervals(List.of(doctorId), startsAt, endsAt).isEmpty()) {
            throw new DoctorProfileException("DOCTOR_SHIFT_UNAVAILABLE",
                    "Bác sĩ đã được duyệt báo nghỉ/báo bận trong khoảng thời gian này. Vui lòng chọn thời gian khác hoặc bác sĩ khác.");
        }
    }
    private DoctorProfileException invalid() { return new DoctorProfileException("DOCTOR_RESOURCE_REQUEST_INVALID"); }
}
