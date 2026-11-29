package fu.fa26.sep490.g58.otcms_be.visit.repository;

import fu.fa26.sep490.g58.otcms_be.visit.model.entity.VisitRoomJpaEntity;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.time.Instant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface VisitRoomJpaRepository extends JpaRepository<VisitRoomJpaEntity, UUID> {
    interface ImagingQueueRoomRow {
        boolean getActive();
        String getType();
        boolean getImagingCapability();
        UUID getServiceId();
        UUID getRoomId();
        String getRoomCode();
        String getDisplayLabel();
    }

    @Query(value = """
            select s.service_id as "serviceId", r.id as "roomId", r.room_code as "roomCode", r.display_label as "displayLabel",
                r.active as active, r.room_type as type,
                r.capabilities @> ARRAY['IMAGING_ROOM'] as "imagingCapability"
            from rooms r join room_supported_services s on s.room_id = r.id
            where s.service_id in (:serviceIds)
            order by r.room_code, r.id
            """, nativeQuery = true)
    List<ImagingQueueRoomRow> findImagingQueueRooms(@Param("serviceIds") java.util.Collection<UUID> serviceIds);

    @Query("select r from VisitRoomJpaEntity r where r.active = true and r.type = 'LABORATORY' "
            + "and :serviceId member of r.supportedServiceIds order by r.roomCode, r.id")
    List<VisitRoomJpaEntity> findLaboratoryRoomsForService(@Param("serviceId") UUID serviceId);

    /**
     * Rooms among {@code roomIds} with an active laboratory technician on a work shift covering {@code at}.
     * Same rule as the imaging room check (StaffRoomAssignmentRepository), limited to LAB_TECHNICIAN accounts.
     */
    @Query("select distinct s.roomId from DoctorWorkShiftJpaEntity s "
            + "join StaffProfileJpaEntity p on p.id = s.doctorProfileId join AccountJpaEntity a on a.id = p.accountId "
            + "where s.roomId in :roomIds and p.status = 'ACTIVE' "
            + "and a.status = fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountStatus.ACTIVE "
            + "and a.accountType = fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountType.LAB_TECHNICIAN "
            + "and s.startsAt <= :at and s.endsAt > :at")
    List<UUID> findRoomIdsWithActiveLabTechnician(@Param("roomIds") java.util.Collection<UUID> roomIds,
            @Param("at") Instant at);

    boolean existsByRoomCode(String roomCode);

    List<VisitRoomJpaEntity> findAllByOrderByRoomCodeAscIdAsc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select room from VisitRoomJpaEntity room where room.id = :roomId")
    Optional<VisitRoomJpaEntity> findByIdForUpdate(@Param("roomId") UUID roomId);

    @Query(value = """
            select exists(
                select 1 from room_reservations
                where room_id = :roomId
                  and (status = 'IN_PROGRESS' or (status = 'CLEANING' and reserved_until > :now))
            ) or exists(
                select 1 from queue_entries
                where room_id = :roomId
                  and status in ('WAITING', 'CALLED', 'ABSENT', 'IN_EXAMINATION')
            ) or exists(
                select 1 from work_shifts
                where room_id = :roomId
                  and ends_at > :now
            )
            """, nativeQuery = true)
    boolean hasBlockingUse(@Param("roomId") UUID roomId, @Param("now") Instant now);

    @Query(value = """
            select jsonb_build_object(
                'roomCode', r.room_code,
                'displayLabel', r.display_label,
                'type', r.room_type,
                'description', r.description,
                'active', r.active,
                'capabilities', coalesce((
                    select jsonb_agg(c order by c) from unnest(r.capabilities) as c
                ), '[]'::jsonb),
                'supportedServiceIds', coalesce((
                    select jsonb_agg(s.service_id order by s.service_id)
                    from room_supported_services s where s.room_id = r.id
                ), '[]'::jsonb)
            )::text
            from rooms r where r.id = :roomId
            """, nativeQuery = true)
    String snapshot(@Param("roomId") UUID roomId);

}
