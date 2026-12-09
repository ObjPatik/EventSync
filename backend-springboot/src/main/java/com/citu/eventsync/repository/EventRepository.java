package com.citu.eventsync.repository;

import com.citu.eventsync.model.Event;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface EventRepository extends JpaRepository<Event, Integer> {
    List<Event> findByStatus(String status);
    Page<Event> findByStatus(String status, Pageable pageable);
    List<Event> findByOrganizerUserId(Integer orgId);
    Page<Event> findByOrganizerUserId(Integer orgId, Pageable pageable);

    @Query("""
            SELECT e FROM Event e
            WHERE e.status = 'published'
              AND (:category IS NULL OR LOWER(e.category) = LOWER(:category))
              AND (:search IS NULL OR LOWER(e.title) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(e.location) LIKE LOWER(CONCAT('%', :search, '%')))
            """)
    Page<Event> searchPublished(
            @Param("category") String category,
            @Param("search") String search,
            Pageable pageable);
}
