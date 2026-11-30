package fu.fa26.sep490.g58.otcms_be.visit.service.impl;

import fu.fa26.sep490.g58.otcms_be.billing.event.ServiceOrderPaidEvent;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalServiceOrderQueueService;
import fu.fa26.sep490.g58.otcms_be.visit.service.ServiceQueueService;
import java.time.Clock;
import java.time.Duration;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Puts a paid service order into its room queue after the payment commits. A failure here must never undo or fail
 * the payment. Paid orders without eligible staffed rooms are picked up by the retry sweep.
 */
@Component
public class ServiceOrderPaidAdmissionListener {
    private static final Logger log = LoggerFactory.getLogger(ServiceOrderPaidAdmissionListener.class);
    private final ServiceQueueService serviceQueue;
    private final ClinicalServiceOrderQueueService orders;
    private final Clock clock;

    public ServiceOrderPaidAdmissionListener(ServiceQueueService serviceQueue,
            ClinicalServiceOrderQueueService orders, Clock clock) {
        this.serviceQueue = serviceQueue;
        this.orders = orders;
        this.clock = clock;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onServiceOrderPaid(ServiceOrderPaidEvent event) {
        admit(event.serviceOrderId());
    }

    @Scheduled(fixedDelayString = "${otcms.visit.service-admission-retry-ms:30000}")
    public void retryPaidOrders() {
        orders.findPaidOrdersWithoutRoom(clock.instant().minus(Duration.ofDays(7))).forEach(this::admit);
    }

    private void admit(UUID orderId) {
        try {
            serviceQueue.admitPaidOrder(orderId);
        } catch (RuntimeException failure) {
            log.warn("Room admission of paid service order {} failed", orderId, failure);
        }
    }
}
