package com.neakit.dashboard.web;

import java.util.List;

import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.neakit.dashboard.service.PostService;
import com.neakit.dashboard.service.PublishService;
import com.neakit.dashboard.web.Dtos.PostDto;
import com.neakit.dashboard.web.Dtos.StatsDto;
import com.neakit.dashboard.web.Dtos.TargetDto;
import com.neakit.dashboard.web.Dtos.TargetRequest;

@RestController
@RequestMapping("/api")
public class PostController {

    private final PostService posts;
    private final PublishService publisher;

    public PostController(PostService posts, PublishService publisher) {
        this.posts = posts;
        this.publisher = publisher;
    }

    /** Multipart: "file" (video), "targets" (JSON array part), optional "title" and "caption". */
    @PostMapping(path = "/posts", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public PostDto create(@RequestPart("file") MultipartFile file,
            @RequestPart("targets") List<TargetRequest> targets,
            @RequestParam(required = false) String title,
            @RequestParam(required = false) String caption) {
        PostDto post = posts.create(file, title, caption, targets);
        publisher.dispatch(post.targets().stream().map(TargetDto::id).toList());
        return post;
    }

    @GetMapping("/posts")
    public List<PostDto> list(@RequestParam(defaultValue = "100") int limit) {
        return posts.list(limit);
    }

    @GetMapping("/posts/{id}")
    public PostDto get(@PathVariable Long id) {
        return posts.get(id);
    }

    /** Streams the stored video for the in-dashboard preview (supports Range requests). */
    @GetMapping("/posts/{id}/video")
    public ResponseEntity<Resource> video(@PathVariable Long id) {
        PostService.VideoFile video = posts.video(id);
        Resource resource = new FileSystemResource(video.path());
        if (!resource.isReadable()) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(video.contentType())).body(resource);
    }

    @PostMapping("/posts/{id}/targets/{targetId}/retry")
    public PostDto retry(@PathVariable Long id, @PathVariable Long targetId) {
        publisher.dispatch(List.of(posts.retry(id, targetId)));
        return posts.get(id);
    }

    @DeleteMapping("/posts/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        posts.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/stats")
    public StatsDto stats() {
        return posts.stats();
    }
}
