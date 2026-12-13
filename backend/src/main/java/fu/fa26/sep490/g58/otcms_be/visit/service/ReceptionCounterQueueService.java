package fu.fa26.sep490.g58.otcms_be.visit.service;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.CounterQueueListResponse;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.CounterTicketItem;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.PublicTicketResponse;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * Unified reception counter queue service (plain daily integers 1, 2, 3...)
 * backed solely by {@code queue_entries} with {@code stage = 'RECEPTION'}.
 */
public interface ReceptionCounterQueueService {
    PublicTicketResponse issueWalkInTicket(String displayName, String phone, String serviceType);

    CounterTicketItem issueWalkInManual(String displayName, String phone, String serviceType,
            AuthenticatedAccount actor);

    CounterTicketItem ensureQueuedForAppointment(UUID appointmentId, String displayName, Instant arrivedAt);

    CounterTicketItem ensureQueuedForCashClinicalOrder(UUID visitId, UUID serviceOrderRoundId, Instant queuedAt);

    PublicTicketResponse getPublicTicketStatus(String ticketToken);

    CounterQueueListResponse listToday(AuthenticatedAccount actor);

    Optional<CounterTicketItem> callNext(AuthenticatedAccount actor);

    CounterTicketItem callSpecific(UUID entryId, AuthenticatedAccount actor);

    CounterTicketItem markAbsent(UUID entryId, AuthenticatedAccount actor);

    CounterTicketItem recall(UUID entryId, AuthenticatedAccount actor);

    CounterTicketItem complete(UUID entryId, UUID visitId, String reason, AuthenticatedAccount actor);
}
