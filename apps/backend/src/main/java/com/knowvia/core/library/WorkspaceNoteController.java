package com.knowvia.core.library;

import java.util.List;
import java.util.UUID;

import com.knowvia.core.notes.WorkspaceNotes;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import static com.knowvia.core.notes.WorkspaceNotes.*;

/** 资料库会话保护下的笔记接口，从已授权资料取得来源标题和 URL。 */
@RestController
@RequestMapping("/api/v1/workspaces/{space}")
class WorkspaceNoteController {
    private final LibraryService library;
    private final WorkspaceNotes notes;

    WorkspaceNoteController(LibraryService library, WorkspaceNotes notes) {
        this.library = library;
        this.notes = notes;
    }

    @GetMapping("/notes")
    List<Summary> list(@PathVariable UUID space, Authentication auth) {
        library.requireWorkspace(space, auth.getName());
        return notes.list(space);
    }

    @GetMapping("/notes/{id}")
    Detail detail(@PathVariable UUID space, @PathVariable UUID id, Authentication auth) {
        library.requireWorkspace(space, auth.getName());
        return notes.detail(space, id);
    }

    @PostMapping("/notes")
    Note create(@PathVariable UUID space, @RequestBody Create input, Authentication auth) {
        library.requireWorkspace(space, auth.getName());
        return notes.create(space, input);
    }

    @PatchMapping("/notes/{id}")
    Note save(@PathVariable UUID space, @PathVariable UUID id, @RequestBody Edit input, Authentication auth) {
        library.requireWorkspace(space, auth.getName());
        return notes.save(space, id, input);
    }

    @GetMapping("/notes/{id}/versions")
    List<VersionSummary> versions(@PathVariable UUID space, @PathVariable UUID id,
                                  @RequestParam(defaultValue = "9223372036854775807") long before, Authentication auth) {
        library.requireWorkspace(space, auth.getName());
        return notes.versions(space, id, before);
    }

    @GetMapping("/notes/{id}/versions/{version}")
    Snapshot version(@PathVariable UUID space, @PathVariable UUID id, @PathVariable long version, Authentication auth) {
        library.requireWorkspace(space, auth.getName());
        return notes.version(space, id, version);
    }

    @PostMapping("/resources/{resource}/note-excerpts")
    UUID capture(@PathVariable UUID space, @PathVariable UUID resource, @RequestBody Capture input, Authentication auth) {
        var source = library.detail(space, auth.getName(), resource).resource();
        return notes.capture(space, resource, source.title(), source.url(), input);
    }
}
