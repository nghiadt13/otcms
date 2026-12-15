package fu.fa26.sep490.g58.otcms_be.billing;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.billing.repository.InvoiceItemRepository;
import fu.fa26.sep490.g58.otcms_be.billing.service.impl.AutoConfirmRefundReceiptJob;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class AutoConfirmRefundReceiptJobTest {
    @Test
    void sweepAutoConfirmsReceiptsOlderThan72Hours() {
        InvoiceItemRepository repo = mock(InvoiceItemRepository.class);
        Instant now = Instant.parse("2026-12-18T10:00:00Z");
        Instant expectedCutoff = now.minus(Duration.ofHours(72));
        when(repo.autoConfirmExpiredRefundReceipts(expectedCutoff, now)).thenReturn(3);

        var job = new AutoConfirmRefundReceiptJob(repo, Clock.fixed(now, ZoneOffset.UTC));
        assertEquals(3, job.sweepExpiredReceipts());
        verify(repo).autoConfirmExpiredRefundReceipts(expectedCutoff, now);
    }
}
