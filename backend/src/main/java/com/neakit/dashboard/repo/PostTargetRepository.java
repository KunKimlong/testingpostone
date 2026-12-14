package com.neakit.dashboard.repo;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.neakit.dashboard.model.PostTarget;
import com.neakit.dashboard.model.TargetStatus;

public interface PostTargetRepository extends JpaRepository<PostTarget, Long> {

    List<PostTarget> findByStatusIn(Collection<TargetStatus> statuses);

    List<PostTarget> findByCreatedAtAfter(Instant since);

    long countByStatus(TargetStatus status);

    long countByStatusIn(Collection<TargetStatus> statuses);

    @Modifying
    @Query("update PostTarget t set t.account = null where t.account.id = :accountId")
    void detachAccount(@Param("accountId") Long accountId);
}
