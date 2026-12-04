package fu.fa26.sep490.g58.otcms_be.staff.repository;

import fu.fa26.sep490.g58.otcms_be.staff.model.entity.DoctorWorkShiftJpaEntity;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

public interface DoctorWorkShiftRepository extends JpaRepository<DoctorWorkShiftJpaEntity, UUID> {
    @Query("select case when count(s) > 0 then true else false end from DoctorWorkShiftJpaEntity s "
            + "join StaffProfileJpaEntity p on p.id = s.doctorProfileId "
            + "where p.accountId = :accountId and p.status = 'ACTIVE' and s.roomId is not null "
            + "and s.segmentStatus = 'ACTIVE' and s.startsAt <= :at and s.endsAt > :at")
    boolean hasActiveRoomShift(@Param("accountId") UUID accountId, @Param("at") Instant at);
    @Query("select case when count(s) > 0 then true else false end from DoctorWorkShiftJpaEntity s "
            + "join StaffProfileJpaEntity p on p.id = s.doctorProfileId "
            + "where p.accountId = :accountId and p.status = 'ACTIVE' and s.roomId = :roomId "
            + "and s.segmentStatus = 'ACTIVE' and s.startsAt <= :at and s.endsAt > :at")
    boolean hasActiveRoomAssignment(@Param("accountId") UUID accountId, @Param("roomId") UUID roomId,
                                    @Param("at") Instant at);

    @Query("select distinct p.id from DoctorWorkShiftJpaEntity s join StaffProfileJpaEntity p on p.id=s.doctorProfileId "
            + "where p.accountId=:accountId and p.status='ACTIVE' and s.roomId=:roomId "
            + "and s.segmentStatus = 'ACTIVE' and s.startsAt <= :at and s.endsAt > :at")
    List<UUID> findActiveStaffProfileIds(@Param("accountId") UUID accountId, @Param("roomId") UUID roomId,
            @Param("at") Instant at);

    @Query("select distinct p.id from DoctorWorkShiftJpaEntity s join StaffProfileJpaEntity p on p.id=s.doctorProfileId "
            + "where p.accountId=:accountId and p.status='ACTIVE' and s.roomId is not null "
            + "and s.segmentStatus = 'ACTIVE' and s.startsAt <= :at and s.endsAt > :at")
    List<UUID> findActiveRoomStaffProfileIds(@Param("accountId") UUID accountId, @Param("at") Instant at);

    @Query("select s from DoctorWorkShiftJpaEntity s where s.doctorProfileId=:doctorProfileId and s.segmentStatus='ACTIVE' order by s.startsAt,s.id")
    List<DoctorWorkShiftJpaEntity> findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(@Param("doctorProfileId") UUID doctorProfileId);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from DoctorWorkShiftJpaEntity s where s.id=:id and s.doctorProfileId=:doctorProfileId and s.segmentStatus='ACTIVE'")
    java.util.Optional<DoctorWorkShiftJpaEntity> findByIdAndDoctorProfileId(@Param("id") UUID id, @Param("doctorProfileId") UUID doctorProfileId);
    @Query("select s from DoctorWorkShiftJpaEntity s where s.id = :shiftId and s.doctorProfileId = :doctorId and s.segmentStatus='ACTIVE'")
    java.util.Optional<DoctorWorkShiftJpaEntity> findForAvailability(@Param("shiftId") UUID shiftId,
            @Param("doctorId") UUID doctorProfileId);
    @Query("select case when count(s)>0 then true else false end from DoctorWorkShiftJpaEntity s where s.doctorProfileId=:doctorProfileId and s.endsAt>:now and s.segmentStatus='ACTIVE'")
    boolean existsByDoctorProfileIdAndEndsAtAfter(@Param("doctorProfileId") UUID doctorProfileId, @Param("now") Instant now);
    @Query("select case when count(s)>0 then true else false end from DoctorWorkShiftJpaEntity s where s.doctorProfileId=:doctorProfileId and s.startsAt<=:startsAt and s.endsAt>=:endsAt and s.segmentStatus='ACTIVE'")
    boolean existsByDoctorProfileIdAndStartsAtLessThanEqualAndEndsAtGreaterThanEqual(
            @Param("doctorProfileId") UUID doctorProfileId, @Param("startsAt") Instant startsAt, @Param("endsAt") Instant endsAt);

    @Query("select case when count(s) > 0 then true else false end from DoctorWorkShiftJpaEntity s "
            + "where s.segmentStatus='ACTIVE' and s.roomId=:roomId and s.startsAt < :endsAt and s.endsAt > :startsAt "
            + "and (:ignoreId is null or s.id <> :ignoreId)")
    boolean existsRoomOverlap(@Param("roomId") UUID roomId, @Param("startsAt") Instant startsAt,
            @Param("endsAt") Instant endsAt, @Param("ignoreId") UUID ignoreId);

    @Query("select s from DoctorWorkShiftJpaEntity s where s.doctorProfileId = :doctorId "
            + "and s.startsAt < :rangeEnd and s.endsAt > :rangeStart order by s.startsAt, s.id")
    List<DoctorWorkShiftJpaEntity> findInRange(@Param("doctorId") UUID doctorId,
                                               @Param("rangeStart") Instant rangeStart,
                                               @Param("rangeEnd") Instant rangeEnd);

    @Query("select s from DoctorWorkShiftJpaEntity s where s.doctorProfileId in :doctorIds "
            + "and s.segmentStatus='ACTIVE' and s.startsAt < :rangeEnd and s.endsAt > :rangeStart "
            + "order by s.doctorProfileId, s.startsAt, s.id")
    List<DoctorWorkShiftJpaEntity> findOverlapping(@Param("doctorIds") List<UUID> doctorIds,
                                                   @Param("rangeStart") Instant rangeStart,
                                                   @Param("rangeEnd") Instant rangeEnd);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from DoctorWorkShiftJpaEntity s where s.doctorProfileId = :doctorId "
            + "and s.segmentStatus='ACTIVE' and s.startsAt <= :startsAt and s.endsAt >= :endsAt")
    List<DoctorWorkShiftJpaEntity> lockShiftsCovering(@Param("doctorId") UUID doctorId,
            @Param("startsAt") Instant startsAt, @Param("endsAt") Instant endsAt);
}
