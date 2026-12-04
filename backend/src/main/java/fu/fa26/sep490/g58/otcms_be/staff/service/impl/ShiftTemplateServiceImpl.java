package fu.fa26.sep490.g58.otcms_be.staff.service.impl;

import fu.fa26.sep490.g58.otcms_be.common.audit.AuditEntry;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.ShiftTemplateDtos;
import fu.fa26.sep490.g58.otcms_be.staff.exception.ShiftTemplateException;
import fu.fa26.sep490.g58.otcms_be.staff.model.entity.ShiftTemplateJpaEntity;
import fu.fa26.sep490.g58.otcms_be.staff.repository.ShiftTemplateRepository;
import fu.fa26.sep490.g58.otcms_be.staff.service.ShiftTemplateService;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ShiftTemplateServiceImpl implements ShiftTemplateService {
    private final ShiftTemplateRepository templates;
    private final CoordinationGuardService guard;
    private final AuditLogWriter audit;
    public ShiftTemplateServiceImpl(ShiftTemplateRepository templates, CoordinationGuardService guard, AuditLogWriter audit) {
        this.templates = templates; this.guard = guard; this.audit = audit;
    }
    @Override @Transactional(readOnly = true)
    public List<ShiftTemplateDtos.Response> list() {
        return templates.findAllByOrderByStartsAtLocalAscCodeAsc().stream().map(this::response).toList();
    }
    @Override @Transactional(readOnly = true)
    public java.util.Optional<ShiftTemplateService.AssignmentSnapshot> findForAssignment(UUID id, boolean includeInactive) {
        if (id == null) return java.util.Optional.empty();
        return templates.findById(id).filter(template -> includeInactive || template.active()).map(template ->
                new ShiftTemplateService.AssignmentSnapshot(template.id(), template.startsAtLocal(),
                        template.endsAtLocal(), template.endDayOffset(), template.slotDurationMinutes(),
                        template.endBufferMinutes()));
    }
    @Override @Transactional
    public ShiftTemplateDtos.Response update(UUID id, ShiftTemplateDtos.Update r, UUID actorId) {
        if (r == null || r.displayName() == null || r.displayName().isBlank() || r.displayName().length() > 80
                || r.displayName().indexOf('\0') >= 0 || r.startsAtLocal() == null || r.endsAtLocal() == null
                || r.endDayOffset() == null || r.endDayOffset() < 0 || r.endDayOffset() > 1
                || r.slotDurationMinutes() == null || r.slotDurationMinutes() <= 0
                || r.endBufferMinutes() == null || r.endBufferMinutes() < 0 || r.active() == null || r.version() == null)
            throw new ShiftTemplateException(ShiftTemplateException.Reason.INVALID);
        long seconds = Duration.between(r.startsAtLocal(), r.endsAtLocal()).getSeconds() + r.endDayOffset() * 86400L;
        if (seconds <= 0 || seconds > 86400 || seconds < ((long) r.slotDurationMinutes() + r.endBufferMinutes()) * 60)
            throw new ShiftTemplateException(ShiftTemplateException.Reason.INVALID);
        guard.acquire();
        var entity = templates.findById(id).orElseThrow(() -> new ShiftTemplateException(ShiftTemplateException.Reason.NOT_FOUND));
        if (entity.version() != r.version()) throw new ShiftTemplateException(ShiftTemplateException.Reason.CONFLICT);
        var before = response(entity);
        entity.update(r.displayName().trim(), r.startsAtLocal(), r.endsAtLocal(), r.endDayOffset(),
                r.slotDurationMinutes(), r.endBufferMinutes(), r.active());
        templates.saveAndFlush(entity);
        var after = response(entity);
        audit.record(AuditEntry.builder("staff_resource_audits", "STAFF_SHIFT", "UPDATE_SHIFT_TEMPLATE", "SHIFT_TEMPLATE")
                .entityId(id).recordLabel(entity.displayName()).actorAccountId(actorId).actorType("ACCOUNT")
                .beforeState(Map.of("template", before)).afterState(Map.of("template", after)).build());
        return after;
    }
    private ShiftTemplateDtos.Response response(ShiftTemplateJpaEntity e) {
        return new ShiftTemplateDtos.Response(e.id(), e.code(), e.displayName(), e.startsAtLocal(), e.endsAtLocal(),
                e.endDayOffset(), e.slotDurationMinutes(), e.endBufferMinutes(), e.active(), e.version());
    }
}
