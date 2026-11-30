package fu.fa26.sep490.g58.otcms_be.staff.model.dto.request;

import jakarta.validation.constraints.NotNull;

/** All three flags are required: a missing flag must not silently switch a doctor off. */
public class DoctorDirectoryStateRequest {
    @NotNull private Boolean publiclyVisible;
    @NotNull private Boolean acceptingNewBookings;
    @NotNull private Boolean inActiveDirectory;
    public DoctorDirectoryStateRequest() { }
    public boolean isPubliclyVisible() { return Boolean.TRUE.equals(publiclyVisible); }
    public boolean isAcceptingNewBookings() { return Boolean.TRUE.equals(acceptingNewBookings); }
    public boolean isInActiveDirectory() { return Boolean.TRUE.equals(inActiveDirectory); }
    public void setPubliclyVisible(Boolean value) { publiclyVisible=value; }
    public void setAcceptingNewBookings(Boolean value) { acceptingNewBookings=value; }
    public void setInActiveDirectory(Boolean value) { inActiveDirectory=value; }
}
