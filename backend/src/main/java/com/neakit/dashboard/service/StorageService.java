package com.neakit.dashboard.service;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import com.neakit.dashboard.config.AppProperties;

/** Keeps uploaded videos on local disk until they are deleted from the dashboard. */
@Service
public class StorageService {

    private final Path root;

    public StorageService(AppProperties props) {
        this.root = Path.of(props.storageDir()).toAbsolutePath().normalize();
        try {
            Files.createDirectories(root);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot create storage directory " + root, e);
        }
    }

    /** Stores the upload under a generated name and returns that name. */
    public String store(MultipartFile file) {
        String original = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        int dot = original.lastIndexOf('.');
        String ext = dot >= 0 ? original.substring(dot).toLowerCase().replaceAll("[^.a-z0-9]", "") : "";
        if (ext.length() > 6) {
            ext = "";
        }
        String name = UUID.randomUUID() + ext;
        try {
            file.transferTo(root.resolve(name));
        } catch (IOException e) {
            throw new UncheckedIOException("Could not save the uploaded file", e);
        }
        return name;
    }

    public Path resolve(String storedFilename) {
        Path path = root.resolve(storedFilename).normalize();
        if (!path.startsWith(root)) {
            throw new IllegalArgumentException("Invalid file name");
        }
        return path;
    }

    public void delete(String storedFilename) {
        try {
            Files.deleteIfExists(resolve(storedFilename));
        } catch (IOException e) {
            // The database row is already gone; a leftover file is harmless.
        }
    }
}
