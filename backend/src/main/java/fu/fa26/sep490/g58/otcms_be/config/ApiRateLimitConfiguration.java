package fu.fa26.sep490.g58.otcms_be.config;

import fu.fa26.sep490.g58.otcms_be.appointment.web.TrustedProxyIpResolver;
import fu.fa26.sep490.g58.otcms_be.common.web.ApiRateLimitInterceptor;
import fu.fa26.sep490.g58.otcms_be.common.web.ApiRateLimitLimiter;
import java.time.Clock;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
@EnableConfigurationProperties(ApiRateLimitProperties.class)
public class ApiRateLimitConfiguration implements WebMvcConfigurer {
    private final ApiRateLimitInterceptor interceptor;

    public ApiRateLimitConfiguration(
            ApiRateLimitProperties properties,
            ObjectProvider<TrustedProxyIpResolver> ipResolverProvider,
            ObjectProvider<Clock> clockProvider) {
        Clock clock = clockProvider.getIfAvailable(Clock::systemUTC);
        ApiRateLimitLimiter limiter = new ApiRateLimitLimiter(properties, clock);
        this.interceptor = new ApiRateLimitInterceptor(
                properties, limiter, ipResolverProvider.getIfAvailable(), clock);
    }

    @Bean
    ApiRateLimitInterceptor apiRateLimitInterceptor() {
        return interceptor;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(interceptor);
    }
}
