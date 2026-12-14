package com.neakit.dashboard.model;

public enum TargetStatus {
    /** Queued, nothing sent yet. */
    PENDING,
    /** Video bytes are being sent to the platform. */
    UPLOADING,
    /** Upload finished; the platform is processing the video. */
    PROCESSING,
    PUBLISHED,
    FAILED;

    public boolean active() {
        return this == PENDING || this == UPLOADING || this == PROCESSING;
    }
}
