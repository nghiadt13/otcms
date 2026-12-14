package fu.fa26.sep490.g58.otcms_be.visit.controller;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.CompleteTicketRequest;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.CounterQueueListResponse;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.CounterTicketItem;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.DispatchTargetResponse;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.ManualWalkInRequest;
import fu.fa26.sep490.g58.otcms_be.visit.service.ReceptionCounterQueueService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/reception/counter-queue")
@PreAuthorize("hasRole('RECEPTIONIST')")
public class ReceptionCounterQueueController {
    private final ReceptionCounterQueueService service;

    public ReceptionCounterQueueController(ReceptionCounterQueueService service) {
        this.service = service;
    }

    @GetMapping
    public CounterQueueListResponse listToday(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "5") int size,
            @RequestParam(required = false) String search,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        return service.listToday(
                search,
                PageRequest.of(safePage, safeSize, Sort.by("queue_number").ascending()),
                actor);
    }

    @GetMapping("/{entryId}/dispatch-target")
    public DispatchTargetResponse resolveDispatchTarget(
            @PathVariable UUID entryId,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        return service.resolveDispatchTarget(entryId, actor);
    }

    @PostMapping("/walk-in")
    public ResponseEntity<CounterTicketItem> issueWalkInManual(
            @Valid @RequestBody(required = false) ManualWalkInRequest body,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        CounterTicketItem created = service.issueWalkInManual(
                body == null ? null : body.displayName(),
                body == null ? null : body.phone(),
                body == null || body.serviceType() == null ? null : body.serviceType().name(),
                actor);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping("/call-next")
    public ResponseEntity<CounterTicketItem> callNext(@AuthenticationPrincipal AuthenticatedAccount actor) {
        return service.callNext(actor)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @PostMapping("/{entryId}/call")
    public CounterTicketItem callSpecific(
            @PathVariable UUID entryId,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        return service.callSpecific(entryId, actor);
    }

    @PostMapping("/{entryId}/absent")
    public CounterTicketItem markAbsent(
            @PathVariable UUID entryId,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        return service.markAbsent(entryId, actor);
    }

    @PostMapping("/{entryId}/recall")
    public CounterTicketItem recall(
            @PathVariable UUID entryId,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        return service.recall(entryId, actor);
    }

    @PostMapping("/{entryId}/complete")
    public CounterTicketItem complete(
            @PathVariable UUID entryId,
            @Valid @RequestBody(required = false) CompleteTicketRequest body,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        return service.complete(
                entryId,
                body == null ? null : body.visitId(),
                body == null ? null : body.reason(),
                actor);
    }
}
