package com.knowvia.core.library;

import com.knowvia.core.reading.ReadingAssistanceService;
import com.knowvia.core.reading.ResourceQuestions;
import com.knowvia.core.webcontent.WebContentService;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import static com.knowvia.core.library.LibraryModels.*;

/** 资料库 HTTP 入口。只从已认证会话读取身份，路径中的空间 ID 交给服务校验。 */
@RestController
@RequestMapping("/api/v1/workspaces/{workspaceId}")
class LibraryController {
    private final LibraryService library;
    private final ReadingAssistanceService reading;
    private final ResourceQuestions questions;

    LibraryController(LibraryService library, ReadingAssistanceService reading, ResourceQuestions questions) {
        this.library = library;
        this.reading = reading;
        this.questions = questions;
    }

    @GetMapping("/folders")
    List<Folder> folders(@PathVariable UUID workspaceId, Authentication authentication) {
        return library.folders(workspaceId, authentication.getName());
    }

    @PostMapping("/folders")
    @ResponseStatus(HttpStatus.CREATED)
    Folder createFolder(@PathVariable UUID workspaceId, @RequestBody NewFolder folder, Authentication authentication) {
        return library.createFolder(workspaceId, authentication.getName(), folder);
    }

    @GetMapping("/tags")
    List<Tag> tags(@PathVariable UUID workspaceId, Authentication authentication) {
        return library.tags(workspaceId, authentication.getName());
    }

    @PostMapping("/tags")
    @ResponseStatus(HttpStatus.CREATED)
    Tag createTag(@PathVariable UUID workspaceId, @RequestBody NewTag tag, Authentication authentication) {
        return library.createTag(workspaceId, authentication.getName(), tag);
    }

    @PostMapping("/resources")
    ResponseEntity<SavedResource> saveBookmark(@PathVariable UUID workspaceId, @RequestBody Bookmark bookmark,
                                              Authentication authentication) {
        var result = library.saveBookmark(workspaceId, authentication.getName(), bookmark);
        return ResponseEntity.status(result.reused() ? HttpStatus.OK : HttpStatus.CREATED).body(result);
    }

    @GetMapping("/inbox")
    ResourcePage inbox(@PathVariable UUID workspaceId, @RequestParam(required = false) UUID cursor,
                       @RequestParam(required = false) UUID folderId, @RequestParam(required = false) UUID tagId,
                       @RequestParam(defaultValue = "30") int limit, Authentication authentication) {
        return library.list(workspaceId, authentication.getName(), true, folderId, tagId, cursor, limit);
    }

    @GetMapping("/resources")
    ResourcePage resources(@PathVariable UUID workspaceId, @RequestParam(required = false) UUID cursor,
                           @RequestParam(required = false) UUID folderId, @RequestParam(required = false) UUID tagId,
                       @RequestParam(defaultValue = "30") int limit, Authentication authentication) {
        return library.list(workspaceId, authentication.getName(), false, folderId, tagId, cursor, limit);
    }

    @GetMapping("/resources/{resourceId}")
    Classification resource(@PathVariable UUID workspaceId, @PathVariable UUID resourceId,
                            Authentication authentication) {
        return library.detail(workspaceId, authentication.getName(), resourceId);
    }

    // 读正文与重试沿用资料的空间授权，整理命令不改变正文状态。
    @GetMapping("/resources/{resourceId}/content")
    WebContentService.Content content(@PathVariable UUID workspaceId, @PathVariable UUID resourceId,
                                      Authentication authentication) {
        return library.content(workspaceId, authentication.getName(), resourceId);
    }

    @PostMapping("/resources/{resourceId}/content/retry")
    WebContentService.Content retryContent(@PathVariable UUID workspaceId, @PathVariable UUID resourceId,
                                           Authentication authentication) {
        return library.requestExtraction(workspaceId, authentication.getName(), resourceId);
    }

    // 快转请求复用正文的空间与资料授权，浏览器不能传入音轨地址或供应商参数。
    @PostMapping("/resources/{resourceId}/content/video-transcription")
    WebContentService.Content transcribeVideo(@PathVariable UUID workspaceId, @PathVariable UUID resourceId,
                                               @RequestBody VideoTranscriptionRequest request, Authentication authentication) {
        return library.transcribeVideo(workspaceId, authentication.getName(), resourceId, request.mode());
    }

    record VideoTranscriptionRequest(String mode) {}

    @GetMapping("/resources/{resourceId}/reading-assistance")
    ReadingAssistanceService.View readingAssistance(@PathVariable UUID workspaceId, @PathVariable UUID resourceId,
                                                     Authentication authentication) {
        library.requireResource(workspaceId, authentication.getName(), resourceId);
        return reading.read(workspaceId, resourceId);
    }

    @PostMapping("/resources/{resourceId}/reading-assistance")
    ReadingAssistanceService.View requestReadingAssistance(@PathVariable UUID workspaceId, @PathVariable UUID resourceId,
                                                            @RequestBody ReadingRequest request,
                                                            Authentication authentication) {
        // 发起模型调用前，与读取结果使用同样的空间和资料归属校验。
        library.requireResource(workspaceId, authentication.getName(), resourceId);
        return reading.request(workspaceId, resourceId, request.bodyVersion());
    }

    record ReadingRequest(String bodyVersion) {}

    @GetMapping("/resources/{resourceId}/questions")
    ResourceQuestions.History questions(@PathVariable UUID workspaceId, @PathVariable UUID resourceId,
                                        @RequestParam(required = false) UUID before, Authentication authentication) {
        library.requireResource(workspaceId, authentication.getName(), resourceId);
        return questions.history(workspaceId, resourceId, before);
    }

    @PostMapping("/resources/{resourceId}/questions")
    ResourceQuestions.Turn ask(@PathVariable UUID workspaceId, @PathVariable UUID resourceId,
                               @RequestBody ResourceQuestions.Request request, Authentication authentication) {
        library.requireResource(workspaceId, authentication.getName(), resourceId);
        return questions.ask(workspaceId, resourceId, request);
    }

    @GetMapping("/resources/{resourceId}/questions/{id}")
    ResourceQuestions.Turn question(@PathVariable UUID workspaceId, @PathVariable UUID resourceId,
                                    @PathVariable UUID id, Authentication authentication) {
        library.requireResource(workspaceId, authentication.getName(), resourceId);
        return questions.get(workspaceId, resourceId, id);
    }

    @PostMapping("/resources/{resourceId}/questions/{id}/retry")
    ResourceQuestions.Turn retryQuestion(@PathVariable UUID workspaceId, @PathVariable UUID resourceId,
                                         @PathVariable UUID id, Authentication authentication) {
        library.requireResource(workspaceId, authentication.getName(), resourceId);
        return questions.retry(workspaceId, resourceId, id);
    }

    @PostMapping("/resources/{resourceId}/complete-organization")
    OrganizationResult complete(@PathVariable UUID workspaceId, @PathVariable UUID resourceId,
                                @RequestBody(required = false) CompleteOrganization input, Authentication authentication) {
        UUID destination = input == null ? null : input.destinationFolderId();
        return library.complete(workspaceId, authentication.getName(), resourceId, destination);
    }

    @PostMapping("/resources/batch-complete-organization")
    BatchOrganizationResult completeBatch(@PathVariable UUID workspaceId, @RequestBody BatchOrganization input,
                                          Authentication authentication) {
        return library.completeBatch(workspaceId, authentication.getName(), input);
    }

    @PostMapping("/resources/{resourceId}/return-to-inbox")
    OrganizationResult returnToInbox(@PathVariable UUID workspaceId, @PathVariable UUID resourceId,
                                     Authentication authentication) {
        return library.returnToInbox(workspaceId, authentication.getName(), resourceId);
    }

    @PatchMapping("/resources/{resourceId}/classification")
    Classification classify(@PathVariable UUID workspaceId, @PathVariable UUID resourceId,
                            @RequestBody ClassificationEdit edit, Authentication authentication) {
        return library.editClassification(workspaceId, authentication.getName(), resourceId, edit);
    }
}
