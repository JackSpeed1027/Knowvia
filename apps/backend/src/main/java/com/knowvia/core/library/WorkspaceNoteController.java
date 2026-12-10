package com.knowvia.core.library;

import java.util.List;
import java.util.UUID;

import com.knowvia.core.notes.WorkspaceNotes;
import com.knowvia.core.reading.ResourceQuestions;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import static com.knowvia.core.notes.WorkspaceNotes.*;

/** 资料库会话保护下的笔记接口，从已授权资料取得来源标题和 URL。 */
@RestController
@RequestMapping("/api/v1/workspaces/{space}")
class WorkspaceNoteController {
    private final LibraryService library;
    private final WorkspaceNotes notes;
    private final ResourceQuestions questions;

    WorkspaceNoteController(LibraryService library, WorkspaceNotes notes, ResourceQuestions questions) {
        this.library = library;
        this.notes = notes;
        this.questions = questions;
    }

    @GetMapping("/notes")
    List<Summary> list(@PathVariable UUID space, Authentication auth) {
        library.requireWorkspace(space, auth.getName());
        return notes.list(space);
    }

    @GetMapping("/folders/{folder}/notes")
    List<Summary> listInFolder(@PathVariable UUID space, @PathVariable UUID folder, Authentication auth) {
        library.requireWorkspace(space, auth.getName());
        library.requireFolder(space, folder);
        return notes.listInFolder(space, folder);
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

    @GetMapping("/resources/{resource}/questions/{turn}/note-draft")
    QuestionDraft questionDraft(@PathVariable UUID space, @PathVariable UUID resource, @PathVariable UUID turn,
                                Authentication auth) {
        var source = library.detail(space, auth.getName(), resource).resource();
        return notes.questionDraft(space, resource, source.title(), questions.get(space, resource, turn));
    }

    @PostMapping("/resources/{resource}/questions/{turn}/note-draft")
    Note saveQuestionDraft(@PathVariable UUID space, @PathVariable UUID resource, @PathVariable UUID turn,
                           @RequestBody SourceCreate input, Authentication auth) {
        var source = library.detail(space, auth.getName(), resource).resource();
        if (input.folderId() != null) library.requireFolder(space, input.folderId());
        return notes.saveQuestionDraft(space, resource, source.title(), source.url(), questions.get(space, resource, turn), input);
    }

    @GetMapping("/resources/{resource}/video-summary/{version}/note-draft")
    QuestionDraft videoSummaryDraft(@PathVariable UUID space, @PathVariable UUID resource,
                                    @PathVariable String version, Authentication auth) {
        var source = library.detail(space, auth.getName(), resource).resource();
        return notes.videoSummaryDraft(space, resource, version, source.title());
    }

    @PostMapping("/resources/{resource}/video-summary/{version}/note-draft")
    Note saveVideoSummaryDraft(@PathVariable UUID space, @PathVariable UUID resource, @PathVariable String version,
                               @RequestBody SourceCreate input, Authentication auth) {
        var source = library.detail(space, auth.getName(), resource).resource();
        if (input.folderId() != null) library.requireFolder(space, input.folderId());
        return notes.saveVideoSummaryDraft(space, resource, version, source.title(), source.url(), input);
    }
}
