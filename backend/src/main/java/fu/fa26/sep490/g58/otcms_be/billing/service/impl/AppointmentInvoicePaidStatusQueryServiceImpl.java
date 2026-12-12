package fu.fa26.sep490.g58.otcms_be.billing.service.impl;

import fu.fa26.sep490.g58.otcms_be.billing.model.InvoiceItemStatus;
import fu.fa26.sep490.g58.otcms_be.billing.model.InvoiceStatus;
import fu.fa26.sep490.g58.otcms_be.billing.model.entity.InvoiceItemJpaEntity;
import fu.fa26.sep490.g58.otcms_be.billing.model.entity.InvoiceJpaEntity;
import fu.fa26.sep490.g58.otcms_be.billing.repository.InvoiceItemRepository;
import fu.fa26.sep490.g58.otcms_be.billing.repository.InvoiceRepository;
import fu.fa26.sep490.g58.otcms_be.billing.service.AppointmentInvoicePaidStatusQueryService;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AppointmentInvoicePaidStatusQueryServiceImpl implements AppointmentInvoicePaidStatusQueryService {
    private final InvoiceRepository invoices;
    private final InvoiceItemRepository items;

    public AppointmentInvoicePaidStatusQueryServiceImpl(InvoiceRepository invoices) {
        this(invoices, null);
    }

    @Autowired
    public AppointmentInvoicePaidStatusQueryServiceImpl(InvoiceRepository invoices, InvoiceItemRepository items) {
        this.invoices = invoices;
        this.items = items;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<UUID, Boolean> paidStatus(Collection<UUID> appointmentIds) {
        if (appointmentIds == null || appointmentIds.isEmpty()) return Map.of();
        return invoices.findAllByAppointmentIdIn(appointmentIds).stream()
                .filter(invoice -> invoice.getAppointmentId() != null)
                .collect(Collectors.toUnmodifiableMap(invoice -> invoice.getAppointmentId(),
                        invoice -> invoice.getStatus() == InvoiceStatus.PAID));
    }

    @Override
    @Transactional(readOnly = true)
    public Map<UUID, String> feeStatuses(Collection<UUID> appointmentIds) {
        if (appointmentIds == null || appointmentIds.isEmpty()) return Map.of();
        List<InvoiceJpaEntity> found = invoices.findAllByAppointmentIdIn(appointmentIds).stream()
                .filter(invoice -> invoice.getAppointmentId() != null)
                .toList();
        if (found.isEmpty()) return Map.of();
        Map<UUID, List<InvoiceItemJpaEntity>> itemsByInvoice = items == null ? Map.of()
                : items.findAllByInvoiceIdIn(found.stream().map(InvoiceJpaEntity::getId).toList()).stream()
                        .collect(Collectors.groupingBy(InvoiceItemJpaEntity::getInvoiceId));
        return found.stream().collect(Collectors.toUnmodifiableMap(
                InvoiceJpaEntity::getAppointmentId,
                invoice -> resolveStatus(invoice, itemsByInvoice.getOrDefault(invoice.getId(), List.of()))));
    }

    private static String resolveStatus(InvoiceJpaEntity invoice, List<InvoiceItemJpaEntity> invoiceItems) {
        boolean hasRefunded = invoiceItems.stream()
                .anyMatch(item -> InvoiceItemStatus.REFUNDED_VALUE.equals(item.getRefundStatus()));
        if (hasRefunded) return "REFUNDED";
        boolean hasRefundPending = invoiceItems.stream()
                .anyMatch(item -> InvoiceItemStatus.REFUND_PENDING_VALUE.equals(item.getRefundStatus()));
        if (hasRefundPending) return "REFUND_PENDING";
        return invoice.getStatus() == InvoiceStatus.PAID ? "PAID" : "UNPAID";
    }
}
