package com.citu.eventsync.repository;

import com.citu.eventsync.model.EmailNotification;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface EmailNotificationRepository extends JpaRepository<EmailNotification, Integer> {
    Page<EmailNotification> findByUserIdOrderBySentAtDesc(Integer userId, Pageable pageable);
}
