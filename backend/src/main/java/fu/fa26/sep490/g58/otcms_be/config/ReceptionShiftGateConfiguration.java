package fu.fa26.sep490.g58.otcms_be.config;

import fu.fa26.sep490.g58.otcms_be.common.web.ReceptionShiftGateInterceptor;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffRoomAssignmentQueryService;
import java.time.Clock;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class ReceptionShiftGateConfiguration implements WebMvcConfigurer {
    private final ReceptionShiftGateInterceptor interceptor;

    public ReceptionShiftGateConfiguration(
            ObjectProvider<StaffRoomAssignmentQueryService> roomAssignmentsProvider,
            ObjectProvider<Clock> clockProvider) {
        this.interceptor = new ReceptionShiftGateInterceptor(
                roomAssignmentsProvider.getIfAvailable(),
                clockProvider.getIfAvailable(Clock::systemUTC));
    }

    @Bean
    ReceptionShiftGateInterceptor receptionShiftGateInterceptor() {
        return interceptor;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(interceptor);
    }
}
