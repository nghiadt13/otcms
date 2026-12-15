package fu.fa26.sep490.g58.otcms_be.billing.service.impl;

import fu.fa26.sep490.g58.otcms_be.billing.repository.InvoiceItemRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Automatically marks refunded items as RECEIVED when the patient has not responded within 72 hours
 * after the clinic confirmed the refund, so completed refunds do not stay awaiting confirmation indefinitely.
 */
@Component
public class AutoConfirmRefundReceiptJob {
    public static final Duration AUTO_CONFIRM_WINDOW = Duration.ofHours(72);
    private static final Logger log = LoggerFactory.getLogger(AutoConfirmRefundReceiptJob.class);

    private final InvoiceItemRepository items;
    private final Clock clock;

    public AutoConfirmRefundReceiptJob(InvoiceItemRepository items, Clock clock) {
        this.items = items;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${billing.refund.auto-confirm-sweep-ms:3600000}")
    @Transactional
    public int sweepExpiredReceipts() {
        Instant now = Instant.now(clock);
        Instant cutoff = now.minus(AUTO_CONFIRM_WINDOW);
        int updated = items.autoConfirmExpiredRefundReceipts(cutoff, now);
        if (updated > 0) {
            log.info("Auto-confirmed {} refund receipt(s) after 72h without patient response", updated);
        }
        return updated;
    }
}
