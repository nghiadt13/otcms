package fu.fa26.sep490.g58.otcms_be.visit.service.impl;

import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditEntry;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.JsonNode;
import fu.fa26.sep490.g58.otcms_be.common.exception.CoordinationGuardUnavailableException;
import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitOperationException;
import fu.fa26.sep490.g58.otcms_be.visit.mapper.VisitRoomMapper;
import fu.fa26.sep490.g58.otcms_be.visit.model.VisitRoom;
import fu.fa26.sep490.g58.otcms_be.visit.model.VisitRoomType;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.VisitRoomJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitRoomJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.ManageVisitRoomService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.ClinicServiceType;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.GetClinicServiceCatalogService;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.LinkedHashSet;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ManageVisitRoomServiceImpl implements ManageVisitRoomService {
    private final CoordinationGuardService guard;
    private final VisitRoomJpaRepository rooms;
    private final GetClinicServiceCatalogService catalog;
    private final Clock clock;
    private final AuditLogWriter auditLog;
    private final ObjectMapper objectMapper;

    public ManageVisitRoomServiceImpl(CoordinationGuardService guard, VisitRoomJpaRepository rooms,
            GetClinicServiceCatalogService catalog, Clock clock, AuditLogWriter auditLog, ObjectMapper objectMapper) {
        this.guard = guard;
        this.rooms = rooms;
        this.catalog = catalog;
        this.clock = clock;
        this.auditLog = auditLog;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional(readOnly = true)
    public List<VisitRoom> listAll() {
        try {
            return rooms.findAllByOrderByRoomCodeAscIdAsc().stream().map(VisitRoomMapper::toModel).toList();
        } catch (DataAccessException exception) {
            throw new VisitOperationException("DEPENDENCY_UNAVAILABLE", exception);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<VisitRoom> listByType(VisitRoomType type) {
        if (type == null) return listAll();
        try {
            return rooms.findAllByTypeOrderByRoomCodeAscIdAsc(type.name()).stream()
                    .map(VisitRoomMapper::toModel).toList();
        } catch (DataAccessException exception) {
            throw new VisitOperationException("DEPENDENCY_UNAVAILABLE", exception);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public VisitRoom get(UUID roomId) {
        if (roomId == null) throw new VisitOperationException("VALIDATION_FAILED");
        return rooms.findById(roomId).map(VisitRoomMapper::toModel)
                .orElseThrow(() -> new VisitOperationException("ROOM_NOT_FOUND"));
    }

    @Override
    @Transactional
    public VisitRoom create(String roomCode, String displayLabel, VisitRoomType type, String description,
            List<UUID> serviceIds, List<String> capabilities,
            UUID actorAccountId, String correlationId) {
        validateActorAndCorrelation(actorAccountId, correlationId);
        String normalizedCode = normalizeRoomCode(roomCode);
        String normalizedLabel = normalizeLabel(displayLabel);
        VisitRoomType roomType = type == null ? VisitRoomType.EXAMINATION : type;
        String normalizedDescription = normalizeDescription(description);
        acquireGuard();
        Set<UUID> normalizedServiceIds = roomType == VisitRoomType.RECEPTION
                ? validateReceptionServices(serviceIds)
                : serviceIds == null && type == null
                        ? Set.of() : validateServices(serviceIds, serviceType(roomType));
        List<String> normalizedCapabilities = capabilities == null || capabilities.isEmpty()
                ? defaultCapabilities(roomType) : normalizeCapabilities(capabilities);
        try {
            if (rooms.existsByRoomCode(normalizedCode)) throw new VisitOperationException("DUPLICATE_ROOM_CODE");
            Instant now = clock.instant();
            VisitRoomJpaEntity room = rooms.saveAndFlush(new VisitRoomJpaEntity(UUID.randomUUID(), normalizedCode,
                    normalizedLabel, roomType.name(), normalizedDescription, true, now, now,
                    Set.copyOf(normalizedCapabilities), normalizedServiceIds));
            appendAudit(room.getId(), actorAccountId, "CREATED", null, correlationId, now);
            return VisitRoomMapper.toModel(room);
        } catch (DataAccessException exception) {
            if (hasSqlState(exception, "23505")) throw new VisitOperationException("DUPLICATE_ROOM_CODE", exception);
            throw new VisitOperationException("DEPENDENCY_UNAVAILABLE", exception);
        }
    }

    @Override
    @Transactional
    public VisitRoom update(UUID roomId, String displayLabel, String description,
            List<UUID> serviceIds, List<String> capabilities,
            UUID actorAccountId, String correlationId) {
        validateRoomCommand(roomId, actorAccountId, correlationId);
        acquireGuard();
        try {
            VisitRoomJpaEntity current = requireRoomForUpdate(roomId);
            String normalizedLabel = displayLabel == null ? current.getDisplayLabel() : normalizeLabel(displayLabel);
            if (current.isActive() && !current.getDisplayLabel().equals(normalizedLabel)) {
                throw new VisitOperationException("VALIDATION_FAILED");
            }
            String normalizedDescription = description == null
                    ? current.getDescription() : normalizeDescription(description);
            VisitRoomType roomType = parseType(current.getType());
            Set<UUID> desiredServiceIds = serviceIds == null
                    ? current.getSupportedServiceIds()
                    : roomType == VisitRoomType.RECEPTION
                            ? validateReceptionServices(serviceIds)
                            : validateServices(serviceIds, serviceType(roomType), current.getSupportedServiceIds());
            Set<String> desiredCapabilities = capabilities == null || capabilities.isEmpty()
                    ? current.getCapabilities() : Set.copyOf(normalizeCapabilities(capabilities));
            if ((!current.getCapabilities().equals(desiredCapabilities)
                    || !current.getSupportedServiceIds().equals(desiredServiceIds))
                    && rooms.hasBlockingUse(roomId, clock.instant())) {
                throw new VisitOperationException("ROOM_HAS_ACTIVE_RESERVATIONS");
            }
            if (current.getDisplayLabel().equals(normalizedLabel)
                    && current.getDescription().equals(normalizedDescription)
                    && current.getCapabilities().equals(desiredCapabilities)
                    && current.getSupportedServiceIds().equals(desiredServiceIds)) return VisitRoomMapper.toModel(current);
            String beforeState = rooms.snapshot(roomId);
            Instant now = clock.instant();
            current.update(normalizedLabel, normalizedDescription, desiredCapabilities, desiredServiceIds, now);
            VisitRoomJpaEntity updated = rooms.saveAndFlush(current);
            appendAudit(roomId, actorAccountId, "UPDATED", beforeState, correlationId, now);
            return VisitRoomMapper.toModel(updated);
        } catch (VisitOperationException exception) {
            throw exception;
        } catch (DataAccessException exception) {
            throw new VisitOperationException("DEPENDENCY_UNAVAILABLE", exception);
        }
    }

    @Override
    @Transactional
    public void deactivate(UUID roomId, UUID actorAccountId, String correlationId) {
        setActive(roomId, false, actorAccountId, correlationId);
    }

    @Override
    @Transactional
    public void activate(UUID roomId, UUID actorAccountId, String correlationId) {
        setActive(roomId, true, actorAccountId, correlationId);
    }

    private void setActive(UUID roomId, boolean active, UUID actorAccountId, String correlationId) {
        validateRoomCommand(roomId, actorAccountId, correlationId);
        acquireGuard();
        try {
            VisitRoomJpaEntity current = requireRoomForUpdate(roomId);
            if (!active && current.isActive() && rooms.hasBlockingUse(roomId, clock.instant())) {
                throw new VisitOperationException("ROOM_HAS_ACTIVE_RESERVATIONS");
            }
            if (current.isActive() == active) return;
            Instant now = clock.instant();
            String beforeState = rooms.snapshot(roomId);
            current.setActive(active, now);
            rooms.saveAndFlush(current);
            appendAudit(roomId, actorAccountId, active ? "ACTIVATED" : "DEACTIVATED",
                    beforeState, correlationId, now);
        } catch (VisitOperationException exception) {
            throw exception;
        } catch (DataAccessException exception) {
            throw new VisitOperationException("DEPENDENCY_UNAVAILABLE", exception);
        }
    }

    private VisitRoomJpaEntity requireRoomForUpdate(UUID roomId) {
        VisitRoomJpaEntity room = rooms.findByIdForUpdate(roomId).orElse(null);
        if (room == null) throw new VisitOperationException("ROOM_NOT_FOUND");
        return room;
    }

    private void appendAudit(UUID roomId, UUID actorAccountId, String action, String beforeState,
            String correlationId, java.time.Instant occurredAt) {
        JsonNode afterState = readJson(rooms.snapshot(roomId));
        String mdcKey = fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter.MDC_KEY;
        String previous = org.slf4j.MDC.get(mdcKey);
        try {
            if (correlationId == null) org.slf4j.MDC.remove(mdcKey);
            else org.slf4j.MDC.put(mdcKey, correlationId);
            auditLog.record(AuditEntry.builder("room_management_audits", "ROOM",
                switch (action) { case "CREATED" -> "CREATE_ROOM"; case "UPDATED" -> "UPDATE_ROOM"; default -> "CHANGE_ROOM_STATUS"; }, "ROOM")
                .entityId(roomId).recordLabel(afterState.path("roomCode").asText()).actorAccountId(actorAccountId)
                .beforeState(beforeState == null ? null : readJson(beforeState)).afterState(afterState)
                .occurredAt(occurredAt).build());
        } finally {
            if (previous == null) org.slf4j.MDC.remove(mdcKey);
            else org.slf4j.MDC.put(mdcKey, previous);
        }
    }

    private JsonNode readJson(String json) {
        try { return objectMapper.readTree(json); }
        catch (tools.jackson.core.JacksonException e) { throw new IllegalStateException(e); }
    }

    private void acquireGuard() {
        try {
            guard.acquire();
        } catch (CoordinationGuardUnavailableException exception) {
            throw new VisitOperationException("DEPENDENCY_UNAVAILABLE", exception);
        } catch (DataAccessException exception) {
            throw new VisitOperationException("DEPENDENCY_UNAVAILABLE", exception);
        }
    }

    private static String normalizeRoomCode(String roomCode) {
        if (roomCode == null || !roomCode.trim().matches("[\\p{L}\\p{N}][\\p{L}\\p{N}_-]{0,63}")) {
            throw new VisitOperationException("VALIDATION_FAILED");
        }
        return roomCode.trim().toUpperCase(Locale.ROOT);
    }

    private static String normalizeLabel(String displayLabel) {
        if (displayLabel == null) throw new VisitOperationException("VALIDATION_FAILED");
        String label = displayLabel.trim();
        if (label.isEmpty() || label.length() > 128) throw new VisitOperationException("VALIDATION_FAILED");
        return label;
    }

    private static List<String> normalizeCapabilities(List<String> capabilities) {
        if (capabilities == null || capabilities.isEmpty() || capabilities.size() > 32) {
            throw new VisitOperationException("VALIDATION_FAILED");
        }
        List<String> normalized = new ArrayList<>();
        for (String capability : capabilities) {
            if (capability == null || !capability.matches("[A-Z][A-Z0-9_]{0,63}")
                    || "NONE".equals(capability) || normalized.contains(capability)) {
                throw new VisitOperationException("VALIDATION_FAILED");
            }
            normalized.add(capability);
        }
        normalized.sort(Comparator.naturalOrder());
        return List.copyOf(normalized);
    }

    private Set<UUID> validateReceptionServices(List<UUID> serviceIds) {
        if (serviceIds != null && !serviceIds.isEmpty())
            throw new VisitOperationException("VALIDATION_FAILED");
        return Set.of();
    }

    private Set<UUID> validateServices(List<UUID> serviceIds, ClinicServiceType type) {
        return validateServices(serviceIds, type, Set.of());
    }

    private Set<UUID> validateServices(List<UUID> serviceIds, ClinicServiceType type, Set<UUID> retainedIds) {
        if (serviceIds == null || serviceIds.isEmpty() || serviceIds.size() > 32
                || (type == ClinicServiceType.IMAGING && serviceIds.size() > 1)
                || serviceIds.stream().anyMatch(java.util.Objects::isNull)) {
            throw new VisitOperationException("VALIDATION_FAILED");
        }
        Set<UUID> ids = new LinkedHashSet<>(serviceIds);
        if (ids.size() != serviceIds.size()) throw new VisitOperationException("VALIDATION_FAILED");
        var knownServices = catalog.roomOptions(type, true).stream()
                .collect(java.util.stream.Collectors.toMap(service -> service.id(), service -> service.active()));
        if (ids.stream().anyMatch(id -> !knownServices.containsKey(id)
                || (!knownServices.get(id) && !retainedIds.contains(id)))) {
            throw new VisitOperationException("VALIDATION_FAILED");
        }
        return Set.copyOf(ids);
    }

    private static List<String> defaultCapabilities(VisitRoomType type) {
        return switch (type) {
            case EXAMINATION -> List.of("EXAM_ROOM");
            case IMAGING -> List.of("IMAGING_ROOM");
            case LABORATORY -> List.of("LAB_ROOM");
            case RECEPTION -> List.of("RECEPTION_DESK");
        };
    }

    private static VisitRoomType parseType(String type) {
        try {
            return VisitRoomType.valueOf(type);
        } catch (RuntimeException exception) {
            throw new VisitOperationException("VALIDATION_FAILED", exception);
        }
    }

    private static ClinicServiceType serviceType(VisitRoomType type) {
        if (type == VisitRoomType.RECEPTION) throw new VisitOperationException("VALIDATION_FAILED");
        return ClinicServiceType.valueOf(type.name());
    }

    private static String normalizeDescription(String description) {
        if (description == null) return "";
        String normalized = description.trim();
        if (normalized.length() > 1000) throw new VisitOperationException("VALIDATION_FAILED");
        return normalized;
    }

    private static void validateRoomCommand(UUID roomId, UUID actorAccountId, String correlationId) {
        if (roomId == null) throw new VisitOperationException("VALIDATION_FAILED");
        validateActorAndCorrelation(actorAccountId, correlationId);
    }

    private static void validateActorAndCorrelation(UUID actorAccountId, String correlationId) {
        if (actorAccountId == null || correlationId == null || correlationId.isBlank()
                || correlationId.length() > 128) throw new VisitOperationException("VALIDATION_FAILED");
    }

    private static boolean hasSqlState(Throwable failure, String expected) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sqlException) {
                for (SQLException next = sqlException; next != null; next = next.getNextException()) {
                    if (expected.equals(next.getSQLState())) return true;
                }
            }
        }
        return false;
    }
}
