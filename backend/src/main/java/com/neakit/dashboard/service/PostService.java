package com.neakit.dashboard.service;

import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import com.neakit.dashboard.model.Platform;
import com.neakit.dashboard.model.Post;
import com.neakit.dashboard.model.PostTarget;
import com.neakit.dashboard.model.SocialAccount;
import com.neakit.dashboard.model.TargetStatus;
import com.neakit.dashboard.repo.PostRepository;
import com.neakit.dashboard.repo.PostTargetRepository;
import com.neakit.dashboard.repo.SocialAccountRepository;
import com.neakit.dashboard.web.Dtos.DayStat;
import com.neakit.dashboard.web.Dtos.PostDto;
import com.neakit.dashboard.web.Dtos.StatsDto;
import com.neakit.dashboard.web.Dtos.TargetRequest;

@Service
public class PostService {

    private static final List<TargetStatus> ACTIVE =
            List.of(TargetStatus.PENDING, TargetStatus.UPLOADING, TargetStatus.PROCESSING);
    private static final int CHART_DAYS = 14;

    private final PostRepository posts;
    private final PostTargetRepository targets;
    private final SocialAccountRepository accounts;
    private final StorageService storage;

    public PostService(PostRepository posts, PostTargetRepository targets, SocialAccountRepository accounts,
            StorageService storage) {
        this.posts = posts;
        this.targets = targets;
        this.accounts = accounts;
        this.storage = storage;
    }

    /** Saves the video and one queued target per selected account. Publishing is started by the caller. */
    @Transactional
    public PostDto create(MultipartFile file, String title, String caption, List<TargetRequest> requests) {
        if (file == null || file.isEmpty()) {
            throw ApiException.badRequest("Choose a video file to upload.");
        }
        String contentType = file.getContentType() == null ? "" : file.getContentType();
        if (!contentType.startsWith("video/")) {
            throw ApiException.badRequest("Only video files can be uploaded.");
        }
        if (requests == null || requests.isEmpty()) {
            throw ApiException.badRequest("Select at least one account to publish to.");
        }
        if (caption != null && caption.length() > 2200) {
            throw ApiException.badRequest("The caption is limited to 2,200 characters.");
        }
        if (title != null && title.length() > 255) {
            throw ApiException.badRequest("The title is limited to 255 characters.");
        }

        Post post = new Post();
        post.setTitle(blankToNull(title));
        post.setCaption(blankToNull(caption));
        post.setOriginalFilename(file.getOriginalFilename() == null ? "video" : file.getOriginalFilename());
        post.setFileSize(file.getSize());
        post.setContentType(contentType);

        Set<Long> seen = new HashSet<>();
        for (TargetRequest request : requests) {
            if (request.accountId() == null || !seen.add(request.accountId())) {
                continue;
            }
            SocialAccount account = accounts.findById(request.accountId())
                    .orElseThrow(() -> ApiException.badRequest("A selected account is no longer connected."));
            PostTarget target = new PostTarget();
            target.setPost(post);
            target.setAccount(account);
            target.setPlatform(account.getPlatform());
            target.setAccountName(account.getDisplayName());
            if (account.getPlatform() == Platform.TIKTOK) {
                target.setPrivacyLevel(request.privacyLevel() == null || request.privacyLevel().isBlank()
                        ? "SELF_ONLY" : request.privacyLevel());
                target.setDisableComment(Boolean.TRUE.equals(request.disableComment()));
                target.setDisableDuet(Boolean.TRUE.equals(request.disableDuet()));
                target.setDisableStitch(Boolean.TRUE.equals(request.disableStitch()));
            }
            post.getTargets().add(target);
        }
        if (post.getTargets().isEmpty()) {
            throw ApiException.badRequest("Select at least one account to publish to.");
        }

        String stored = storage.store(file);
        post.setStoredFilename(stored);
        try {
            return PostDto.of(posts.saveAndFlush(post));
        } catch (RuntimeException e) {
            storage.delete(stored);
            throw e;
        }
    }

    @Transactional(readOnly = true)
    public List<PostDto> list(int limit) {
        return posts.findAllByOrderByCreatedAtDesc(PageRequest.of(0, Math.clamp(limit, 1, 200))).stream()
                .map(PostDto::of).toList();
    }

    @Transactional(readOnly = true)
    public PostDto get(Long id) {
        return PostDto.of(find(id));
    }

    @Transactional(readOnly = true)
    public VideoFile video(Long id) {
        Post post = find(id);
        return new VideoFile(storage.resolve(post.getStoredFilename()), post.getContentType());
    }

    public record VideoFile(Path path, String contentType) {}

    /** Puts a failed target back in the queue; the caller starts publishing. */
    @Transactional
    public Long retry(Long postId, Long targetId) {
        PostTarget target = targets.findById(targetId)
                .filter(t -> t.getPost().getId().equals(postId))
                .orElseThrow(() -> ApiException.notFound("Post target not found"));
        if (target.getStatus() != TargetStatus.FAILED) {
            throw ApiException.conflict("Only failed uploads can be retried.");
        }
        if (target.getAccount() == null) {
            throw ApiException.conflict("This account was disconnected. Reconnect it and upload again.");
        }
        target.setStatus(TargetStatus.PENDING);
        target.setProgress(0);
        target.setErrorMessage(null);
        target.setExternalId(null);
        target.setUpdatedAt(Instant.now());
        return target.getId();
    }

    /** Removes the post from the dashboard and deletes the stored video. Does not touch the platforms. */
    @Transactional
    public void delete(Long id) {
        Post post = find(id);
        if (post.getTargets().stream().anyMatch(t -> t.getStatus().active())) {
            throw ApiException.conflict("This post is still publishing. Wait for it to finish first.");
        }
        String stored = post.getStoredFilename();
        posts.delete(post);
        posts.flush();
        storage.delete(stored);
    }

    @Transactional(readOnly = true)
    public StatsDto stats() {
        ZoneId zone = ZoneId.systemDefault();
        LocalDate today = LocalDate.now(zone);
        LocalDate first = today.minusDays(CHART_DAYS - 1);

        Map<LocalDate, long[]> perDay = new LinkedHashMap<>();
        for (int i = 0; i < CHART_DAYS; i++) {
            perDay.put(first.plusDays(i), new long[2]);
        }
        for (PostTarget t : targets.findByCreatedAtAfter(first.atStartOfDay(zone).toInstant())) {
            if (t.getStatus() != TargetStatus.PUBLISHED) {
                continue;
            }
            long[] counts = perDay.get(t.getCreatedAt().atZone(zone).toLocalDate());
            if (counts != null) {
                counts[t.getPlatform() == Platform.TIKTOK ? 0 : 1]++;
            }
        }
        List<DayStat> daily = new ArrayList<>();
        perDay.forEach((date, counts) -> daily.add(new DayStat(date.toString(), counts[0], counts[1])));

        return new StatsDto(posts.count(), targets.countByStatus(TargetStatus.PUBLISHED),
                targets.countByStatus(TargetStatus.FAILED), targets.countByStatusIn(ACTIVE), accounts.count(),
                daily);
    }

    private Post find(Long id) {
        return posts.findById(id).orElseThrow(() -> ApiException.notFound("Post not found"));
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
