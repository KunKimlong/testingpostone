package com.neakit.dashboard.config;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final AppProperties props;

    public WebConfig(AppProperties props) {
        this.props = props;
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        String origin = props.frontendUrl().replaceAll("/+$", "");
        registry.addMapping("/api/**")
                .allowedOrigins(origin)
                .allowedMethods("GET", "POST", "DELETE", "OPTIONS")
                .maxAge(3600);
    }

    /** Runs the per-platform publish jobs; each job mostly waits on network I/O. */
    @Bean(destroyMethod = "shutdownNow")
    public ExecutorService publishExecutor() {
        return Executors.newVirtualThreadPerTaskExecutor();
    }
}
