package com.travelora.booking.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.boot.mongodb.autoconfigure.MongoClientSettingsBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.event.EventListener;
import org.springframework.data.mongodb.core.MongoTemplate;

import java.util.concurrent.TimeUnit;

/**
 * Tunes MongoDB connection pooling and timeouts for fast, predictable booking
 * confirmation on small cloud containers, and asynchronously warms the pool
 * after startup so the first customer checkout avoids TLS/auth handshake latency.
 */
@Configuration
public class MongoPerformanceConfig {

    private static final Logger log = LoggerFactory.getLogger(MongoPerformanceConfig.class);

    private final MongoTemplate mongoTemplate;

    public MongoPerformanceConfig(MongoTemplate mongoTemplate) {
        this.mongoTemplate = mongoTemplate;
    }

    @Bean
    public static MongoClientSettingsBuilderCustomizer mongoPoolCustomizer() {
        return builder -> builder
                .applyToConnectionPoolSettings(pool -> pool
                        .minSize(2)
                        .maxSize(20)
                        .maxConnectionIdleTime(10, TimeUnit.MINUTES)
                        .maxWaitTime(5, TimeUnit.SECONDS))
                .applyToSocketSettings(socket -> socket
                        .connectTimeout(5, TimeUnit.SECONDS)
                        .readTimeout(10, TimeUnit.SECONDS))
                .applyToClusterSettings(cluster -> cluster
                        .serverSelectionTimeout(5, TimeUnit.SECONDS));
    }

    @EventListener(ApplicationReadyEvent.class)
    public void warmConnectionPoolAsync() {
        Thread warmup = new Thread(() -> {
            long startNs = System.nanoTime();
            try {
                mongoTemplate.executeCommand("{ ping: 1 }");
                long elapsedMs = (System.nanoTime() - startNs) / 1_000_000L;
                log.info("event=mongo_pool_warmed status=UP duration_ms={}", elapsedMs);
            } catch (Exception ex) {
                long elapsedMs = (System.nanoTime() - startNs) / 1_000_000L;
                // Log only exception class name so connection strings/credentials never appear.
                log.warn("event=mongo_pool_warmup_failed error_type={} duration_ms={}",
                        ex.getClass().getSimpleName(), elapsedMs);
            }
        }, "travelora-mongo-warmup");
        warmup.setDaemon(true);
        warmup.start();
    }
}
