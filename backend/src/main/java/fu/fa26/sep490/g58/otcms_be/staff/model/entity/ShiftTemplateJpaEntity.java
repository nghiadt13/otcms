package fu.fa26.sep490.g58.otcms_be.staff.model.entity;

import jakarta.persistence.*;
import java.time.LocalTime;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.UpdateTimestamp;

@Entity
@Table(name = "shift_templates")
public class ShiftTemplateJpaEntity {
    @Id private UUID id;
    @Column(nullable = false) private String code;
    @Column(name = "display_name", nullable = false) private String displayName;
    @Column(name = "starts_at_local", nullable = false) private LocalTime startsAtLocal;
    @Column(name = "ends_at_local", nullable = false) private LocalTime endsAtLocal;
    @Column(name = "end_day_offset", nullable = false) private short endDayOffset;
    @Column(name = "slot_duration_minutes", nullable = false) private int slotDurationMinutes;
    @Column(name = "end_buffer_minutes", nullable = false) private int endBufferMinutes;
    @Column(nullable = false) private boolean active;
    @Version private long version;
    @UpdateTimestamp @Column(name = "updated_at", nullable = false) private Instant updatedAt;
    protected ShiftTemplateJpaEntity() { }
    public UUID id() { return id; }
    public String code() { return code; }
    public String displayName() { return displayName; }
    public LocalTime startsAtLocal() { return startsAtLocal; }
    public LocalTime endsAtLocal() { return endsAtLocal; }
    public short endDayOffset() { return endDayOffset; }
    public int slotDurationMinutes() { return slotDurationMinutes; }
    public int endBufferMinutes() { return endBufferMinutes; }
    public boolean active() { return active; }
    public long version() { return version; }
    public void update(String name, LocalTime start, LocalTime end, short offset, int slot, int buffer, boolean enabled) {
        displayName = name; startsAtLocal = start; endsAtLocal = end; endDayOffset = offset;
        slotDurationMinutes = slot; endBufferMinutes = buffer; active = enabled;
    }
}
