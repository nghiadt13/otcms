-- Activity log readability: resolve id-only record labels to the person or item admins recognise,
-- expose the free-text reason staff typed (stored in correction_reason or metadata), and the new status of an
-- appointment status change. VISIT_ASSIGNMENT rows carry the visit id as their label. Only these named fields leave audit_logs; before/after snapshots stay private.
CREATE OR REPLACE VIEW activity_log_entries AS
WITH base AS (
    SELECT a.*,
           CASE WHEN a.record_label ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                THEN a.record_label::uuid ELSE a.entity_id END AS lookup_id
    FROM audit_logs a
    WHERE a.visible_in_activity_log
)
SELECT (CASE b.source
            WHEN 'staff_resource_audits' THEN 'staff'
            WHEN 'room_management_audits' THEN 'room'
            WHEN 'service_audits' THEN 'service'
            WHEN 'content_audits' THEN 'content'
            WHEN 'account_management_audits' THEN 'account'
            WHEN 'appointment_audits' THEN 'appointment'
            WHEN 'visit_audits' THEN 'visit'
            WHEN 'visit_assignment_audits' THEN 'care'
            WHEN 'room_reservation_audits' THEN 'room_reservation'
            WHEN 'walk_in_reception_queue_history' THEN 'queue'
            WHEN 'diagnostic_audit_events' THEN 'diagnostic'
            WHEN 'diagnostic_history_access_audits' THEN 'diagnostic_access'
            ELSE 'log'
        END) || ':' || b.id::text   AS id,
       b.occurred_at,
       b.actor_account_id,
       b.category::text             AS category,
       b.action::text               AS action,
       b.record_type::text          AS record_type,
       b.entity_id                  AS record_id,
       coalesce(resolved.label, nullif(b.record_label, ''), resolved.fallback) AS record_label,
       b.correction_reason,
       coalesce(nullif(btrim(b.correction_reason), ''),
                nullif(btrim(b.metadata ->> 'reason'), ''),
                nullif(btrim(b.metadata ->> 'refundReason'), ''),
                nullif(btrim(b.metadata ->> 'note'), ''))                  AS reason,
       CASE WHEN b.action = 'STATUS_CHANGED' THEN b.after_state ->> 'status' END AS status_after
FROM base b
LEFT JOIN LATERAL (
    SELECT CASE CASE b.record_type WHEN 'VISIT_ASSIGNMENT' THEN 'VISIT' ELSE b.record_type END
               WHEN 'ACCOUNT' THEN (
                   SELECT coalesce(nullif(btrim(acc.full_name), ''), nullif(btrim(pp.full_name), ''),
                                   nullif(btrim(acc.display_name), ''), acc.username, acc.normalized_email)
                   FROM accounts acc LEFT JOIN patient_profiles pp ON pp.account_id = acc.id
                   WHERE acc.id = b.lookup_id LIMIT 1)
               WHEN 'PATIENT' THEN (
                   SELECT pp.full_name || coalesce(' (' || pp.patient_code || ')', '')
                   FROM patient_profiles pp WHERE pp.id = b.lookup_id)
               WHEN 'APPOINTMENT' THEN (
                   SELECT pp.full_name || coalesce(' (' || pp.patient_code || ')', '')
                   FROM appointments ap JOIN patient_profiles pp ON pp.id = ap.patient_profile_id
                   WHERE ap.id = b.lookup_id)
               WHEN 'VISIT' THEN (
                   SELECT pp.full_name || coalesce(' (' || pp.patient_code || ')', '')
                   FROM visits v JOIN patient_profiles pp ON pp.id = v.patient_profile_id
                   WHERE v.id = b.lookup_id)
               WHEN 'QUEUE_ENTRY' THEN (
                   SELECT pp.full_name || coalesce(' (' || pp.patient_code || ')', '')
                   FROM queue_entries q JOIN visits v ON v.id = q.visit_id
                   JOIN patient_profiles pp ON pp.id = v.patient_profile_id
                   WHERE q.id = b.entity_id)
               WHEN 'SERVICE_ORDER' THEN (
                   SELECT so.service_name_snapshot || coalesce(' · ' || pp.full_name, '')
                   FROM service_orders so LEFT JOIN patient_profiles pp ON pp.id = so.patient_id
                   WHERE so.id = coalesce(b.entity_id, b.lookup_id))
               WHEN 'DIAGNOSTIC_REQUEST' THEN (
                   SELECT so.service_name_snapshot || coalesce(' · ' || pp.full_name, '')
                   FROM service_orders so LEFT JOIN patient_profiles pp ON pp.id = so.patient_id
                   WHERE so.id = coalesce(b.entity_id, b.lookup_id))
               WHEN 'ADMIN_REQUEST' THEN (
                   SELECT sp.display_name FROM admin_requests ar
                   JOIN staff_profiles sp ON sp.id = ar.staff_profile_id
                   WHERE ar.id = b.lookup_id)
           END AS label,
           upper(left(coalesce(b.lookup_id::text, ''), 8)) AS fallback
) resolved ON true;
