package com.knowvia.core.reading;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import com.knowvia.core.model.WorkspaceModels;
import com.knowvia.core.webcontent.WebContentService;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/** 处理单篇资料的提问及历史。入口先由资料库确认当前用户拥有资料。 */
@Service
public class ResourceQuestions {
    private final ResourceQuestionRepository questions;
    private final WebContentService content;
    private final WorkspaceModels models;

    ResourceQuestions(ResourceQuestionRepository questions, WebContentService content, WorkspaceModels models) {
        this.questions = questions;
        this.content = content;
        this.models = models;
    }

    public History history(UUID workspace, UUID resource, UUID before) {
        var rows = questions.history(workspace, resource, before);
        var turns = rows.size() > 20 ? rows.subList(0, 20) : rows;
        return new History(turns, rows.size() > 20 ? turns.getLast().id() : null, models.choice(workspace) != null);
    }

    /** 单条读取仍限定已授权空间及资料，可用于历史深链。 */
    public Turn get(UUID workspace, UUID resource, UUID id) {
        return questions.find(workspace, resource, id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    public Turn ask(UUID workspace, UUID resource, Request request) {
        if (request.id() == null || request.question() == null || request.question().isBlank() || request.question().length() > 600) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "请填写不超过 600 字的问题");
        }
        var previous = questions.find(workspace, resource, request.id());
        if (previous.isPresent()) return previous.get();
        var source = checkedSource(workspace, resource, request.bodyVersion());
        var selection = request.selection();
        if (selection != null && !ResourceQuestionPrompt.validSelection(source.body(), selection)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "所选文字不属于指定正文段落");
        }
        questions.enqueue(workspace, resource, request, request.question().strip(), selection, source.updatedAt(), model(workspace));
        return questions.find(workspace, resource, request.id()).orElseThrow(ResourceQuestions::conflict);
    }

    public Turn retry(UUID workspace, UUID resource, UUID id) {
        var turn = questions.find(workspace, resource, id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (!"failed".equals(turn.status())) return turn;
        var source = checkedSource(workspace, resource, turn.bodyVersion());
        try {
            questions.retry(workspace, resource, id, source.updatedAt(), model(workspace));
        } catch (DuplicateKeyException activeTask) {
            throw conflict();
        }
        return questions.find(workspace, resource, id).orElseThrow();
    }

    private WebContentService.Content checkedSource(UUID workspace, UUID resource, String version) {
        var source = content.read(workspace, resource);
        if (source.bodyVersion() == null || !source.bodyVersion().equals(version)) throw conflict();
        return source;
    }

    private WorkspaceModels.Choice model(UUID workspace) {
        var choice = models.choice(workspace);
        if (choice == null) throw new ResponseStatusException(HttpStatus.CONFLICT, "请先配置模型");
        return choice;
    }

    private static ResponseStatusException conflict() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "正文已更新或该资料已有正在处理的问题");
    }

    public record Selection(int paragraph, String text) {}
    public record Citation(int paragraph, String quote, String sourceUrl, String timestamp) {
        // 旧网页引文和旧 JSON 仍只有段号与原文。
        public Citation(int paragraph, String quote) { this(paragraph, quote, null, null); }
    }
    public record Answer(String text, List<Citation> citations, boolean partial) {}
    public record Request(UUID id, String bodyVersion, String question, Selection selection) {}
    public record Turn(UUID id, String bodyVersion, String question, Selection selection, String provider, String model,
                       String status, Answer answer, String errorCode, OffsetDateTime createdAt,
                       OffsetDateTime updatedAt, OffsetDateTime retryAt, boolean retryable) {}
    public record History(List<Turn> turns, UUID nextCursor, boolean configured) {}
}
