package com.knowvia.core.library;

import java.io.IOException;
import java.util.UUID;

import com.knowvia.core.discussion.DiscussionSnapshots;
import com.knowvia.core.discussion.DiscussionAcquisition;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

/** 讨论接口与现有资料详情共用空间、资料和会话授权。 */
@RestController
@RequestMapping("/api/v1/workspaces/{space}/resources/{resource}/discussion-snapshots")
class DiscussionSnapshotController {
    private final LibraryService library;
    private final DiscussionSnapshots discussions;
    private final DiscussionAcquisition acquisition;

    DiscussionSnapshotController(LibraryService library, DiscussionSnapshots discussions, DiscussionAcquisition acquisition) {
        this.library = library;
        this.discussions = discussions;
        this.acquisition = acquisition;
    }

    @GetMapping("/capability")
    DiscussionAcquisition.Capability capability(@PathVariable UUID space, @PathVariable UUID resource, Authentication auth) {
        return acquisition.capability(library.detail(space, auth.getName(), resource).resource().url());
    }

    @PostMapping("/fetch")
    DiscussionAcquisition.Result fetch(@PathVariable UUID space, @PathVariable UUID resource, Authentication auth) {
        return acquisition.fetch(space, resource, library.detail(space, auth.getName(), resource).resource().url());
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    DiscussionSnapshots.ImportResult importSnapshot(@PathVariable UUID space, @PathVariable UUID resource,
                                                      HttpServletRequest request, Authentication auth) throws IOException {
        library.requireResource(space, auth.getName(), resource);
        return discussions.save(space, resource, discussions.readImport(request.getInputStream()));
    }

    @GetMapping
    DiscussionSnapshots.SnapshotPage list(@PathVariable UUID space, @PathVariable UUID resource,
                                            @RequestParam(required = false) UUID before,
                                            @RequestParam(defaultValue = "50") int limit, Authentication auth) {
        library.requireResource(space, auth.getName(), resource);
        return discussions.list(space, resource, before, limit);
    }

    @GetMapping("/{snapshot}/comments")
    DiscussionSnapshots.CommentPage comments(@PathVariable UUID space, @PathVariable UUID resource,
                                             @PathVariable UUID snapshot, @RequestParam(defaultValue = "0") int after,
                                             @RequestParam(defaultValue = "50") int limit, Authentication auth) {
        library.requireResource(space, auth.getName(), resource);
        return discussions.comments(space, resource, snapshot, after, limit);
    }

    @GetMapping("/{snapshot}/preparation")
    DiscussionSnapshots.PreparationState preparation(@PathVariable UUID space, @PathVariable UUID resource,
                                                      @PathVariable UUID snapshot, Authentication auth) {
        library.requireResource(space, auth.getName(), resource);
        return discussions.preparation(space, resource, snapshot);
    }

    @PostMapping("/{snapshot}/preparation")
    DiscussionSnapshots.PreparationState prepare(@PathVariable UUID space, @PathVariable UUID resource,
                                                  @PathVariable UUID snapshot, Authentication auth) {
        library.requireResource(space, auth.getName(), resource);
        return discussions.prepare(space, resource, snapshot);
    }
}
