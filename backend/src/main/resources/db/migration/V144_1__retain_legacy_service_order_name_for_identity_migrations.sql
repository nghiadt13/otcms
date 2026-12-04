-- V147 and V148 are already-applied migrations that still target clinical_service_orders.
-- V143 renames that table for the product schema; retain the legacy name until those
-- immutable migrations have run on a clean database. V151 restores the product name.
DO $$
BEGIN
    IF to_regclass('public.service_orders') IS NOT NULL
       AND to_regclass('public.clinical_service_orders') IS NULL THEN
        ALTER TABLE service_orders RENAME TO clinical_service_orders;
    ELSIF to_regclass('public.clinical_service_orders') IS NOT NULL
          AND to_regclass('public.service_orders') IS NULL THEN
        -- A database whose applied V143 predates the table rename already has this name.
        NULL;
    ELSE
        RAISE EXCEPTION 'Expected exactly one of service_orders or clinical_service_orders';
    END IF;
END
$$;
