package fu.fa26.sep490.g58.otcms_be.appointment.controller;

import fu.fa26.sep490.g58.otcms_be.appointment.service.ClinicArrivalProofService;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.PublicTicketResponse;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.PublicWalkInRequest;
import fu.fa26.sep490.g58.otcms_be.visit.service.ReceptionCounterQueueService;
import jakarta.validation.Valid;
import java.time.Clock;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public walk-in QR ticketing endpoints (no login required, protected by short-lived HMAC clinic QR proof).
 * Lives in {@code appointment} to preserve the one-way dependency {@code appointment -> visit}.
 */
@RestController
@RequestMapping("/api/v1/public/counter-queue")
public class PublicCounterQueueController {
    private final ClinicArrivalProofService proofs;
    private final ReceptionCounterQueueService counterQueue;
    private final Clock clock;

    public PublicCounterQueueController(
            ClinicArrivalProofService proofs,
            ReceptionCounterQueueService counterQueue,
            Clock clock) {
        this.proofs = proofs;
        this.counterQueue = counterQueue;
        this.clock = clock;
    }

    @PostMapping("/walk-in")
    public ResponseEntity<PublicTicketResponse> issueWalkIn(@Valid @RequestBody PublicWalkInRequest body) {
        proofs.validateForWalkInForm(body.proof(), clock.instant());
        PublicTicketResponse ticket = counterQueue.issueWalkInTicket(
                body.displayName(),
                body.phone(),
                body.serviceType() == null ? null : body.serviceType().name());
        return ResponseEntity.status(HttpStatus.CREATED).body(ticket);
    }

    @GetMapping("/tickets/{ticketToken}")
    public PublicTicketResponse getTicketStatus(@PathVariable String ticketToken) {
        return counterQueue.getPublicTicketStatus(ticketToken);
    }
}
