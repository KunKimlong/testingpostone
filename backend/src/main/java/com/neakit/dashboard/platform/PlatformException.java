package com.neakit.dashboard.platform;

/** A TikTok or Facebook API call failed; the message is safe to show in the dashboard. */
public class PlatformException extends RuntimeException {

    public PlatformException(String message) {
        super(message);
    }

    public PlatformException(String message, Throwable cause) {
        super(message, cause);
    }
}
