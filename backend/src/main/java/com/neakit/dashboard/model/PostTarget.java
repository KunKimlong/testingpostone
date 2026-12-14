package com.neakit.dashboard.model;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** The delivery of one post to one connected account, with its own status. */
@Entity
@Table(name = "post_target")
public class PostTarget {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "post_id")
    private Post post;

    /** Null once the account has been disconnected; accountName keeps the label. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "account_id")
    private SocialAccount account;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Platform platform;

    @Column(nullable = false)
    private String accountName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TargetStatus status = TargetStatus.PENDING;

    /** Upload progress, 0-100. */
    @Column(nullable = false)
    private int progress;

    /** TikTok publish_id (then post id once known) or Facebook video id. */
    private String externalId;

    @Column(length = 2000)
    private String permalink;

    @Column(length = 2000)
    private String errorMessage;

    // TikTok-only options
    private String privacyLevel;
    private boolean disableComment;
    private boolean disableDuet;
    private boolean disableStitch;

    @Column(nullable = false)
    private Instant createdAt = Instant.now();

    @Column(nullable = false)
    private Instant updatedAt = Instant.now();

    public Long getId() { return id; }

    public Post getPost() { return post; }
    public void setPost(Post post) { this.post = post; }

    public SocialAccount getAccount() { return account; }
    public void setAccount(SocialAccount account) { this.account = account; }

    public Platform getPlatform() { return platform; }
    public void setPlatform(Platform platform) { this.platform = platform; }

    public String getAccountName() { return accountName; }
    public void setAccountName(String accountName) { this.accountName = accountName; }

    public TargetStatus getStatus() { return status; }
    public void setStatus(TargetStatus status) { this.status = status; }

    public int getProgress() { return progress; }
    public void setProgress(int progress) { this.progress = progress; }

    public String getExternalId() { return externalId; }
    public void setExternalId(String externalId) { this.externalId = externalId; }

    public String getPermalink() { return permalink; }
    public void setPermalink(String permalink) { this.permalink = permalink; }

    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }

    public String getPrivacyLevel() { return privacyLevel; }
    public void setPrivacyLevel(String privacyLevel) { this.privacyLevel = privacyLevel; }

    public boolean isDisableComment() { return disableComment; }
    public void setDisableComment(boolean disableComment) { this.disableComment = disableComment; }

    public boolean isDisableDuet() { return disableDuet; }
    public void setDisableDuet(boolean disableDuet) { this.disableDuet = disableDuet; }

    public boolean isDisableStitch() { return disableStitch; }
    public void setDisableStitch(boolean disableStitch) { this.disableStitch = disableStitch; }

    public Instant getCreatedAt() { return createdAt; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
