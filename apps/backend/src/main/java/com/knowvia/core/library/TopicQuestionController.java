package com.knowvia.core.library;

import java.util.UUID;

import com.knowvia.core.reading.TopicQuestions;
import com.knowvia.core.notes.WorkspaceNotes;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

/** 用户身份和空间归属由资料库检查，专题与候选资料由问答模块检查。 */
@RestController
@RequestMapping("/api/v1/workspaces/{space}/folders/{folder}/questions")
class TopicQuestionController {
    private final LibraryService library;
    private final TopicQuestions questions;
    private final WorkspaceNotes notes;

    TopicQuestionController(LibraryService library, TopicQuestions questions, WorkspaceNotes notes) {
        this.library = library;
        this.questions = questions;
        this.notes = notes;
    }

    @GetMapping("/sources")
    TopicQuestions.Options sources(@PathVariable UUID space, @PathVariable UUID folder, Authentication auth) {
        library.requireWorkspace(space, auth.getName());
        return questions.options(space, folder);
    }

    @GetMapping
    TopicQuestions.History history(@PathVariable UUID space, @PathVariable UUID folder,
                                  @RequestParam(required = false) UUID before, Authentication auth) {
        library.requireWorkspace(space, auth.getName());
        return questions.history(space, folder, before);
    }

    @PostMapping
    TopicQuestions.Turn ask(@PathVariable UUID space, @PathVariable UUID folder,
                           @RequestBody TopicQuestions.Request input, Authentication auth) {
        library.requireWorkspace(space, auth.getName());
        return questions.ask(space, folder, input);
    }

    @PostMapping("/{id}/retry")
    TopicQuestions.Turn retry(@PathVariable UUID space, @PathVariable UUID folder,
                             @PathVariable UUID id, Authentication auth) {
        library.requireWorkspace(space, auth.getName());
        return questions.retry(space, folder, id);
    }

    @GetMapping("/{id}")
    TopicQuestions.Turn get(@PathVariable UUID space, @PathVariable UUID folder,
                            @PathVariable UUID id, Authentication auth) {
        library.requireWorkspace(space, auth.getName());
        return questions.get(space, folder, id);
    }

    @GetMapping("/{id}/note-draft")
    WorkspaceNotes.TopicDraft draft(@PathVariable UUID space, @PathVariable UUID folder,
                                    @PathVariable UUID id, Authentication auth) {
        library.requireWorkspace(space, auth.getName());
        return notes.topicDraft(space, questions.folderName(space, folder), questions.get(space, folder, id));
    }

    @PostMapping("/{id}/note-draft")
    WorkspaceNotes.Note saveDraft(@PathVariable UUID space, @PathVariable UUID folder,
                                  @PathVariable UUID id, @RequestBody WorkspaceNotes.Create input, Authentication auth) {
        library.requireWorkspace(space, auth.getName());
        return notes.saveTopicDraft(space, folder, questions.get(space, folder, id), input);
    }
}
