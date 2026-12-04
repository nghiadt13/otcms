package fu.fa26.sep490.g58.otcms_be.staff.repository;

import fu.fa26.sep490.g58.otcms_be.staff.model.entity.ShiftTemplateJpaEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShiftTemplateRepository extends JpaRepository<ShiftTemplateJpaEntity, UUID> {
    List<ShiftTemplateJpaEntity> findAllByOrderByStartsAtLocalAscCodeAsc();
}
