package com.neakit.dashboard.service;

import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.function.Consumer;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.neakit.dashboard.model.Platform;
import com.neakit.dashboard.model.Post;
import com.neakit.dashboard.model.PostTarget;
import com.neakit.dashboard.model.SocialAccount;
import com.neakit.dashboard.model.TargetStatus;
import com.neakit.dashboard.platform.FacebookClient;
import com.neakit.dashboard.platform.PlatformException;
import com.neakit.dashboard.platform.TikTokClient;
import com.neakit.dashboard.repo.PostTargetRepository;

/**
 * Sends one stored video to each selected destination in the background and records progress
 * on the PostTarget row, which the dashboard polls.
 */
@Service
public class PublishService {

    private static final Logger log = LoggerFactory.getLogger(PublishService.class);

    /** TikTok: chunks must be 5-64 MB; the final chunk absorbs the remainder (so stays under 20 MB here). */
    private static final long TIKTOK_CHUNK = 10L * 1024 * 1024;
    private static final Duration POLL_INTERVAL = Duration.ofSeconds(5);
    private static final Duration POLL_TIMEOUT = Duration.ofMinutes(30);

    private final PostTargetRepository targets;
    private final AccountService accountService;
    private final StorageService storage;
    private final TikTokClient tiktok;
    private final FacebookClient facebook;
    private final ExecutorService executor;
    private final TransactionTemplate tx;

    public PublishService(PostTargetRepository targets, AccountService accountService, StorageService storage,
            TikTokClient tiktok, FacebookClient facebook, ExecutorService publishExecutor,
            PlatformTransactionManager txManager) {
        this.targets = targets;
        this.accountService = accountService;
        this.storage = storage;
        this.tiktok = tiktok;
        this.facebook = facebook;
        this.executor = publishExecutor;
        this.tx = new TransactionTemplate(txManager);
    }

    /** Everything a job needs, copied out of the database so no entity is used across threads. */
    private record Job(long targetId, Platform platform, Long accountId, String accountExternalId, boolean demo,
            Path file, long size, String contentType, String title, String caption, String privacyLevel,
            boolean disableComment, boolean disableDuet, boolean disableStitch, String externalId) {}

    public void dispatch(List<Long> targetIds) {
        for (Long id : targetIds) {
            executor.submit(() -> run(id, false));
        }
    }

    /** After a restart: resume watching uploads the platform already has, fail the ones cut off mid-way. */
    @EventListener(ApplicationReadyEvent.class)
    public void recoverInterrupted() {
        List<PostTarget> stuck = targets.findByStatusIn(
                List.of(TargetStatus.PENDING, TargetStatus.UPLOADING, TargetStatus.PROCESSING));
        for (PostTarget t : stuck) {
            long id = t.getId();
            if (t.getStatus() == TargetStatus.PROCESSING && t.getExternalId() != null) {
                executor.submit(() -> run(id, true));
            } else {
                fail(id, "Interrupted by a server restart. Retry to publish again.");
            }
        }
    }

    private void run(long targetId, boolean resumePolling) {
        try {
            Job job = tx.execute(status -> loadJob(targetId));
            if (job == null) {
                return;
            }
            if (job.accountId() == null) {
                throw new PlatformException("This account was disconnected.");
            }
            if (job.demo()) {
                publishDemo(job);
            } else if (job.platform() == Platform.TIKTOK) {
                publishTikTok(job, resumePolling);
            } else {
                publishFacebook(job, resumePolling);
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            log.warn("Publishing target {} failed", targetId, e);
            String message = e instanceof PlatformException ? e.getMessage()
                    : "Unexpected error: " + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
            fail(targetId, message);
        }
    }

    private Job loadJob(long targetId) {
        PostTarget t = targets.findById(targetId).orElse(null);
        if (t == null) {
            return null;
        }
        Post p = t.getPost();
        SocialAccount a = t.getAccount();
        return new Job(targetId, t.getPlatform(), a == null ? null : a.getId(),
                a == null ? null : a.getExternalId(), a != null && a.isDemo(),
                storage.resolve(p.getStoredFilename()), p.getFileSize(), p.getContentType(), p.getTitle(),
                p.getCaption(), t.getPrivacyLevel(), t.isDisableComment(), t.isDisableDuet(), t.isDisableStitch(),
                t.getExternalId());
    }

    // ---------------------------------------------------------------- TikTok

    private void publishTikTok(Job job, boolean resumePolling) throws Exception {
        String token = accountService.freshAccessToken(job.accountId());
        String publishId = job.externalId();

        if (!resumePolling) {
            requireFile(job);
            long size = job.size();
            long chunkSize = Math.min(size, TIKTOK_CHUNK);
            long chunkCount = Math.max(1, size / chunkSize);

            update(job.targetId(), t -> {
                t.setStatus(TargetStatus.UPLOADING);
                t.setProgress(0);
            });
            TikTokClient.InitResult init = tiktok.initDirectPost(token, job.caption(), job.privacyLevel(),
                    job.disableComment(), job.disableDuet(), job.disableStitch(), size, chunkSize, chunkCount);
            publishId = init.publishId();
            String id = publishId;
            update(job.targetId(), t -> t.setExternalId(id));

            try (RandomAccessFile file = new RandomAccessFile(job.file().toFile(), "r")) {
                long offset = 0;
                for (long i = 0; i < chunkCount; i++) {
                    boolean last = i == chunkCount - 1;
                    int length = (int) (last ? size - offset : chunkSize);
                    byte[] chunk = new byte[length];
                    file.seek(offset);
                    file.readFully(chunk);
                    tiktok.uploadChunk(init.uploadUrl(), chunk, offset, size, tiktokContentType(job));
                    offset += length;
                    progress(job.targetId(), offset, size);
                }
            }
            update(job.targetId(), t -> {
                t.setStatus(TargetStatus.PROCESSING);
                t.setProgress(100);
            });
        }

        Instant deadline = Instant.now().plus(POLL_TIMEOUT);
        while (Instant.now().isBefore(deadline)) {
            Thread.sleep(POLL_INTERVAL);
            TikTokClient.PublishStatus status = tiktok.fetchStatus(token, publishId);
            if ("PUBLISH_COMPLETE".equals(status.status())) {
                update(job.targetId(), t -> {
                    t.setStatus(TargetStatus.PUBLISHED);
                    if (status.postId() != null) {
                        t.setExternalId(status.postId());
                    }
                });
                return;
            }
            if ("FAILED".equals(status.status())) {
                throw new PlatformException("TikTok rejected the video: "
                        + (status.failReason() == null ? "unknown reason" : status.failReason()));
            }
        }
        throw new PlatformException("TikTok accepted the upload but is still processing it. "
                + "Check the TikTok app before retrying, to avoid a duplicate post.");
    }

    private static String tiktokContentType(Job job) {
        String type = job.contentType();
        return "video/quicktime".equals(type) || "video/webm".equals(type) ? type : "video/mp4";
    }

    // -------------------------------------------------------------- Facebook

    private void publishFacebook(Job job, boolean resumePolling) throws Exception {
        String token = accountService.freshAccessToken(job.accountId());
        String pageId = job.accountExternalId();
        String videoId = job.externalId();

        if (!resumePolling) {
            requireFile(job);
            long size = job.size();
            update(job.targetId(), t -> {
                t.setStatus(TargetStatus.UPLOADING);
                t.setProgress(0);
            });
            FacebookClient.UploadSession session = facebook.startUpload(pageId, token, size);
            videoId = session.videoId();
            long start = session.startOffset();
            long end = session.endOffset();

            try (RandomAccessFile file = new RandomAccessFile(job.file().toFile(), "r")) {
                // Facebook dictates each chunk's byte range; start == end means everything arrived.
                while (start < end) {
                    byte[] chunk = new byte[(int) (end - start)];
                    file.seek(start);
                    file.readFully(chunk);
                    FacebookClient.Offsets next = facebook.transferChunk(pageId, token, session.sessionId(),
                            start, chunk);
                    if (next.startOffset() < 0 || next.startOffset() < start) {
                        throw new PlatformException("Facebook returned an unexpected upload offset");
                    }
                    start = next.startOffset();
                    end = next.endOffset();
                    progress(job.targetId(), start, size);
                }
            }
            facebook.finishUpload(pageId, token, session.sessionId(), job.title(), job.caption());
            String id = videoId;
            update(job.targetId(), t -> {
                t.setStatus(TargetStatus.PROCESSING);
                t.setProgress(100);
                t.setExternalId(id);
            });
        }

        Instant deadline = Instant.now().plus(POLL_TIMEOUT);
        while (Instant.now().isBefore(deadline)) {
            Thread.sleep(POLL_INTERVAL);
            FacebookClient.VideoStatus status = facebook.videoStatus(videoId, token);
            if ("ready".equalsIgnoreCase(status.status())) {
                update(job.targetId(), t -> {
                    t.setStatus(TargetStatus.PUBLISHED);
                    t.setPermalink(status.permalink());
                });
                return;
            }
            if ("error".equalsIgnoreCase(status.status())) {
                throw new PlatformException("Facebook could not process the video.");
            }
        }
        throw new PlatformException("Facebook accepted the upload but is still processing it. "
                + "Check the Page before retrying, to avoid a duplicate post.");
    }

    // ------------------------------------------------------------------ Demo

    /** Simulated delivery for demo accounts: same status sequence, nothing leaves this machine. */
    private void publishDemo(Job job) throws Exception {
        requireFile(job);
        update(job.targetId(), t -> {
            t.setStatus(TargetStatus.UPLOADING);
            t.setProgress(0);
        });
        for (int percent = 20; percent <= 100; percent += 20) {
            Thread.sleep(600);
            int p = percent;
            update(job.targetId(), t -> t.setProgress(p));
        }
        update(job.targetId(), t -> t.setStatus(TargetStatus.PROCESSING));
        Thread.sleep(2500);
        update(job.targetId(), t -> {
            t.setStatus(TargetStatus.PUBLISHED);
            t.setExternalId("demo-" + job.targetId());
        });
    }

    // --------------------------------------------------------------- helpers

    private static void requireFile(Job job) throws IOException {
        if (!Files.isReadable(job.file())) {
            throw new PlatformException("The video file is no longer on the server.");
        }
        if (Files.size(job.file()) != job.size()) {
            throw new PlatformException("The stored video file is incomplete.");
        }
    }

    private void progress(long targetId, long sent, long total) {
        int percent = total == 0 ? 100 : (int) Math.min(100, sent * 100 / total);
        update(targetId, t -> t.setProgress(percent));
    }

    private void fail(long targetId, String message) {
        update(targetId, t -> {
            t.setStatus(TargetStatus.FAILED);
            t.setErrorMessage(message != null && message.length() > 1900 ? message.substring(0, 1900) : message);
        });
    }

    private void update(long targetId, Consumer<PostTarget> change) {
        tx.executeWithoutResult(status -> targets.findById(targetId).ifPresent(t -> {
            change.accept(t);
            t.setUpdatedAt(Instant.now());
        }));
    }
}
