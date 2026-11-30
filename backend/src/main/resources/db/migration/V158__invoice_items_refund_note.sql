-- The admin's note given when confirming a refund (how the money was paid back); kept on the item so the Refunded tab can show it.
ALTER TABLE invoice_items
    ADD COLUMN refund_note text;
