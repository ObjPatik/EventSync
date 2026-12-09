package com.citu.eventsync.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

public final class IntegrationDtos {

    private IntegrationDtos() {}

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ExternalDeliveryResult {
        private boolean delivered;
        private String provider;
        private String status; // sent, simulated, fallback_queued
        private String userMessage;
        private String errorDetail;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class IntegrationHealth {
        private String provider;
        private boolean configured;
        private boolean reachable;
        private String status;
        private String message;
        private int connectTimeoutMs;
        private int readTimeoutMs;
    }
}
