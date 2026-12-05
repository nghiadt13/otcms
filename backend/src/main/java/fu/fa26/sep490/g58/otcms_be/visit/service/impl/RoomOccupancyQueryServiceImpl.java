package fu.fa26.sep490.g58.otcms_be.visit.service.impl;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.patient.service.PatientClinicalIdentityQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.model.RoomOccupancy;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.response.QueueRoomDtos;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.ClinicVisitJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.repository.ClinicVisitJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.QueueStateMachine;
import fu.fa26.sep490.g58.otcms_be.visit.service.RoomOccupancyQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.service.StaffRoomScopeService;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class RoomOccupancyQueryServiceImpl implements RoomOccupancyQueryService {
    private static final List<String> ACTIVE_STAGES = List.of("EXAM", "SERVICE", "RESULT_REVIEW");

    private final StaffRoomScopeService rooms;
    private final QueueStateMachine queue;
    private final ClinicVisitJpaRepository visits;
    private final PatientClinicalIdentityQueryService patients;

    public RoomOccupancyQueryServiceImpl(StaffRoomScopeService rooms, QueueStateMachine queue,
            ClinicVisitJpaRepository visits, PatientClinicalIdentityQueryService patients) {
        this.rooms = rooms;
        this.queue = queue;
        this.visits = visits;
        this.patients = patients;
    }

    @Override
    public RoomOccupancy current(UUID roomId, AuthenticatedAccount actor) {
        rooms.getVisible(actor, roomId);
        List<QueueRoomDtos.Entry> allEntries = ACTIVE_STAGES.stream()
                .flatMap(stage -> queue.list(roomId, stage, actor).stream())
                .toList();
        List<QueueRoomDtos.Entry> activeEntries = allEntries.stream()
                .filter(entry -> "CALLED".equals(entry.status()) || "IN_EXAMINATION".equals(entry.status()))
                .toList();
        List<QueueRoomDtos.Entry> waitingEntries = allEntries.stream()
                .filter(entry -> "WAITING".equals(entry.status()))
                .sorted(Comparator.comparingLong(QueueRoomDtos.Entry::sortOrder))
                .toList();
        if (activeEntries.isEmpty() && waitingEntries.isEmpty()) {
            return new RoomOccupancy(List.of(), List.of());
        }

        List<UUID> visitIds = java.util.stream.Stream.concat(activeEntries.stream(), waitingEntries.stream())
                .map(QueueRoomDtos.Entry::visitId)
                .distinct()
                .toList();
        Map<UUID, ClinicVisitJpaEntity> visitsById = visits.findAllById(visitIds).stream()
                .collect(Collectors.toMap(ClinicVisitJpaEntity::getId, Function.identity()));
        List<UUID> patientIds = visitIds.stream()
                .map(visitsById::get)
                .filter(Objects::nonNull)
                .map(ClinicVisitJpaEntity::getPatientProfileId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        if (patientIds.isEmpty()) {
            return new RoomOccupancy(List.of(), List.of());
        }
        var identities = patients.findClinicalIdentities(patientIds);

        Map<UUID, RoomOccupancy.Occupant> occupantsByPatient = new LinkedHashMap<>();
        for (QueueRoomDtos.Entry entry : activeEntries) {
            RoomOccupancy.Occupant candidate = toOccupant(entry, visitsById, identities);
            if (candidate == null) continue;
            RoomOccupancy.Occupant previous = occupantsByPatient.get(candidate.patientProfileId());
            if (previous == null || ("CALLED".equals(previous.status()) && "IN_EXAMINATION".equals(entry.status()))) {
                occupantsByPatient.put(candidate.patientProfileId(), candidate);
            }
        }

        Map<UUID, RoomOccupancy.Occupant> waitingByPatient = new LinkedHashMap<>();
        for (QueueRoomDtos.Entry entry : waitingEntries) {
            RoomOccupancy.Occupant candidate = toOccupant(entry, visitsById, identities);
            if (candidate == null || occupantsByPatient.containsKey(candidate.patientProfileId())) continue;
            waitingByPatient.putIfAbsent(candidate.patientProfileId(), candidate);
        }

        return new RoomOccupancy(List.copyOf(occupantsByPatient.values()), List.copyOf(waitingByPatient.values()));
    }

    private static RoomOccupancy.Occupant toOccupant(
            QueueRoomDtos.Entry entry,
            Map<UUID, ClinicVisitJpaEntity> visitsById,
            Map<UUID, PatientClinicalIdentityQueryService.ClinicalIdentity> identities) {
        var visit = visitsById.get(entry.visitId());
        if (visit == null || visit.getPatientProfileId() == null) return null;
        UUID patientId = visit.getPatientProfileId();
        var identity = identities.get(patientId);
        String fullName = identity == null || identity.fullName() == null
                ? "Chưa cập nhật tên" : identity.fullName();
        return new RoomOccupancy.Occupant(patientId, fullName, entry.queueNumber(), entry.stage(), entry.status());
    }
}
