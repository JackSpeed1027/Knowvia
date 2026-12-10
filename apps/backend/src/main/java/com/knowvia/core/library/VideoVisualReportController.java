package com.knowvia.core.library;

import java.util.UUID;

import com.knowvia.core.reading.VideoVisualReports;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 图文报告和 JPEG 走同一授权，图片 URL 没有公开访问令牌。 */
@RestController
@RequestMapping("/api/v1/workspaces/{space}/resources/{resource}/visual-report/{version}")
class VideoVisualReportController {
    private final LibraryService library;
    private final VideoVisualReports reports;

    VideoVisualReportController(LibraryService library, VideoVisualReports reports) {
        this.library = library;
        this.reports = reports;
    }

    @GetMapping
    VideoVisualReports.View read(@PathVariable UUID space, @PathVariable UUID resource, @PathVariable String version,
                                 Authentication user) {
        library.requireResource(space, user.getName(), resource);
        return reports.view(space, resource, version);
    }

    @PostMapping
    VideoVisualReports.View generate(@PathVariable UUID space, @PathVariable UUID resource, @PathVariable String version,
                                     @RequestBody Request request, Authentication user) {
        library.requireResource(space, user.getName(), resource);
        return reports.request(space, resource, version, request.analyze());
    }

    @GetMapping("/frames/{index}")
    ResponseEntity<byte[]> frame(@PathVariable UUID space, @PathVariable UUID resource, @PathVariable String version,
                                 @PathVariable int index, Authentication user) {
        library.requireResource(space, user.getName(), resource);
        return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG).cacheControl(CacheControl.noStore())
                .body(reports.image(space, resource, version, index));
    }

    record Request(boolean analyze) {}
}
