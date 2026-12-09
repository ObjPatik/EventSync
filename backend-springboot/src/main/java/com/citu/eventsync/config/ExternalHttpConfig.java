package com.citu.eventsync.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestTemplate;

import java.time.Duration;

@Configuration
public class ExternalHttpConfig {

    @Bean(name = "sendGridRestTemplate")
    public RestTemplate sendGridRestTemplate(
            RestTemplateBuilder builder,
            @Value("${external.sendgrid.connect-timeout-ms:3000}") int connectTimeoutMs,
            @Value("${external.sendgrid.read-timeout-ms:5000}") int readTimeoutMs) {
        return builder
                .setConnectTimeout(Duration.ofMillis(connectTimeoutMs))
                .setReadTimeout(Duration.ofMillis(readTimeoutMs))
                .build();
    }

    @Bean(name = "supabaseRestTemplate")
    public RestTemplate supabaseRestTemplate(
            RestTemplateBuilder builder,
            @Value("${external.supabase.connect-timeout-ms:3000}") int connectTimeoutMs,
            @Value("${external.supabase.read-timeout-ms:5000}") int readTimeoutMs) {
        return builder
                .setConnectTimeout(Duration.ofMillis(connectTimeoutMs))
                .setReadTimeout(Duration.ofMillis(readTimeoutMs))
                .build();
    }
}
