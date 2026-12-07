package fu.fa26.sep490.g58.otcms_be.visit.controller;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterClaimDtos.ActiveClaim;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterClaimDtos.ClaimNextRequest;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterClaimDtos.ClaimResult;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterClaimDtos.CounterClaimsStateResponse;
import fu.fa26.sep490.g58.otcms_be.visit.service.ReceptionCounterClaimService;
import io.swagger.v3.oas.annotations.Operation;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/reception/counter-claims")
@PreAuthorize("hasAuthority('ROLE_RECEPTIONIST')")
public class ReceptionCounterClaimController {
    private final ReceptionCounterClaimService claims;

    public ReceptionCounterClaimController(ReceptionCounterClaimService claims) {
        this.claims = claims;
    }

    @GetMapping
    @Operation(summary = "Read today's assigned reception counter label and active patient claims")
    public ResponseEntity<CounterClaimsStateResponse> state(
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(claims.getState(actor));
    }

    @PostMapping("/claim-next")
    @Operation(summary = "Atomically claim the next unclaimed appointment in the lane for the signed-in receptionist")
    public ResponseEntity<ActiveClaim> claimNext(
            @AuthenticationPrincipal AuthenticatedAccount actor,
            @RequestBody ClaimNextRequest request) {
        return claims.claimNext(actor, request.candidateAppointmentIds())
                .map(claim -> ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(claim))
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @PostMapping("/{appointmentId}")
    @Operation(summary = "Claim a specific appointment for the signed-in receptionist; returns 409 if held by another")
    public ResponseEntity<ClaimResult> claimSpecific(
            @AuthenticationPrincipal AuthenticatedAccount actor,
            @PathVariable UUID appointmentId) {
        ClaimResult result = claims.claimSpecific(actor, appointmentId);
        HttpStatus status = result.claimed() ? HttpStatus.OK : HttpStatus.CONFLICT;
        return ResponseEntity.status(status)
                .cacheControl(CacheControl.noStore())
                .body(result);
    }

    @DeleteMapping("/{appointmentId}")
    @Operation(summary = "Release an active reception counter claim for an appointment")
    public ResponseEntity<Void> release(
            @AuthenticationPrincipal AuthenticatedAccount actor,
            @PathVariable UUID appointmentId) {
        claims.release(actor, appointmentId);
        return ResponseEntity.noContent().build();
    }
}
