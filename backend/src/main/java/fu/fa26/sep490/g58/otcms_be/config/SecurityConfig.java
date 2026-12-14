package fu.fa26.sep490.g58.otcms_be.config;

import fu.fa26.sep490.g58.otcms_be.auth.security.JwtAuthenticationFilter;
import jakarta.servlet.DispatcherType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.http.HttpMethod;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.http.HttpStatus;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import java.util.ArrayList;
import java.util.List;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {
    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, JwtAuthenticationFilter jwt) throws Exception {
        CookieCsrfTokenRepository csrfTokens = CookieCsrfTokenRepository.withHttpOnlyFalse();
        csrfTokens.setHeaderName("X-CSRF-TOKEN");
        http.cors(cors -> { })
                .csrf(csrf -> csrf.csrfTokenRepository(csrfTokens)
                        .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler())
                        .ignoringRequestMatchers("/api/auth/csrf", "/api/auth/patient/login", "/api/auth/staff/login",
                                "/api/auth/staff/administrator/login", "/api/auth/patient/register",
                                "/api/auth/patient/verify-email", "/api/auth/patient/resend-otp",
                                "/api/v1/payment-webhooks/payos",
                                "/api/v1/public/counter-queue/walk-in"))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(errors -> errors.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                .authorizeHttpRequests(authorize -> authorize
                        // sendError(...) (403 access denied, CSRF failure, unhandled 400/500) makes the container
                        // re-dispatch to /error; without this the real status is replaced by an empty 401.
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        .requestMatchers("/api/auth/**", "/swagger-ui/**", "/swagger-ui.html",
                                "/v3/api-docs", "/v3/api-docs/**", "/api/v1/payment-webhooks/payos",
                                "/dicom-web/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/staff/administrator/login").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/public/queue/rooms/*/now-serving",
                                "/api/v1/public/counter-queue/tickets/*").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/public/counter-queue/walk-in").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/clinic-services", "/api/v1/doctors",
                                "/api/v1/doctors/**", "/api/v1/appointments/availability",
                                "/api/v1/staff-profiles/*/photo", "/api/v1/public/reviews").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/public/website-content", "/api/v1/public/about", "/api/v1/public/articles",
                                "/api/v1/public/articles/**", "/api/v1/public/announcements", "/api/v1/public/announcements/**",
                                "/api/v1/public/website-images/**").permitAll()
                        .requestMatchers(HttpMethod.HEAD, "/api/v1/clinic-services", "/api/v1/appointments/availability")
                                .permitAll()
                        .anyRequest().authenticated())
                .addFilterBefore(jwt, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(SessionSecurityProperties properties) {
        CorsConfiguration cors = new CorsConfiguration();
        List<String> origins = new ArrayList<>();
        origins.addAll(properties.patientOrigins());
        origins.addAll(properties.staffOrigins());
        cors.setAllowedOrigins(origins);
        cors.setAllowedMethods(List.of("GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cors.setAllowedHeaders(List.of("Content-Type", "X-CSRF-TOKEN", "Authorization", "Idempotency-Key", "X-Correlation-ID"));
        cors.addAllowedHeader("X-Expected-Version"); // optimistic-lock header sent by the doctor order cancellation
        cors.setExposedHeaders(List.of("X-Correlation-ID", "Retry-After", "X-RateLimit-Limit", "X-RateLimit-Remaining"));
        cors.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", cors);
        return source;
    }
}
