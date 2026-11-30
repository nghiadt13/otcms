package fu.fa26.sep490.g58.otcms_be.billing.model;

/** Describes how a confirmed payment is allocated to invoice items. */
public enum PaymentAllocationScope {
    /** Every item allocated to the attempt belongs to its invoice. */
    INVOICE,
    /** One attempt may allocate items from several clinical invoices of the same visit. */
    CLINICAL_VISIT
}
