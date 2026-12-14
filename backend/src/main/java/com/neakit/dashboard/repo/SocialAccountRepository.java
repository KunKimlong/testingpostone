package com.neakit.dashboard.repo;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.neakit.dashboard.model.Platform;
import com.neakit.dashboard.model.SocialAccount;

public interface SocialAccountRepository extends JpaRepository<SocialAccount, Long> {

    Optional<SocialAccount> findByPlatformAndExternalId(Platform platform, String externalId);

    List<SocialAccount> findAllByOrderByPlatformAscDisplayNameAsc();
}
