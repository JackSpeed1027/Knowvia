package com.knowvia.core.reading;

import java.time.OffsetDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import com.knowvia.core.model.ChatModel;
import com.knowvia.core.model.WorkspaceModels;
import com.knowvia.core.webcontent.WebContentService;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/** 专题第一版只读取用户点选且仍直接归属该专题的网页。 */
@Service
public class TopicQuestions {
    private final TopicQuestionRepository repository;
    private final WebContentService content;
    private final WorkspaceModels models;
    private final TopicQuestionPrompt prompt;

    TopicQuestions(TopicQuestionRepository repository, WebContentService content, WorkspaceModels models,
                   TopicQuestionPrompt prompt) {
        this.repository = repository;
        this.content = content;
        this.models = models;
        this.prompt = prompt;
    }

    public Options options(UUID space, UUID folder) {
        requireFolder(space, folder);
        var rows = repository.options(space, folder, 101);
        return new Options(rows.stream().limit(100).toList(), rows.size() > 100, models.choice(space) != null);
    }

    public History history(UUID space, UUID folder, UUID before) {
        requireFolder(space, folder);
        var rows = repository.history(space, folder, before);
        var turns = rows.stream().limit(20).toList();
        return new History(turns, rows.size() > 20 ? turns.getLast().id() : null);
    }

    /** 历史深链与笔记草稿只读取指定空间、专题内的问答。 */
    public Turn get(UUID space, UUID folder, UUID id) {
        return repository.find(space, folder, id).orElseThrow(TopicQuestions::missing);
    }

    public String folderName(UUID space, UUID folder) {
        return repository.folderName(space, folder).orElseThrow(TopicQuestions::missing);
    }

    public Turn ask(UUID space, UUID folder, Request request) {
        requireFolder(space, folder);
        var ids = request.resourceIds();
        if (request.id() == null || request.question() == null || request.question().isBlank()
                || request.question().length() > 600 || request.question().indexOf(0) >= 0
                || ids == null || ids.size() < 2 || ids.size() > 4 || ids.stream().anyMatch(Objects::isNull)
                || new HashSet<>(ids).size() != ids.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "请选择 2 至 4 篇不同资料并填写问题");
        }
        var existing = repository.find(space, folder, request.id());
        if (existing.isPresent()) return existing.get();
        var sources = ids.stream().map(id -> captureSource(space, folder, id)).toList();
        var choice = models.choice(space);
        if (choice == null) throw conflict("请先配置模型");
        repository.enqueue(space, folder, request, sources, choice);
        return repository.find(space, folder, request.id()).orElseThrow(() -> conflict("此专题已有问题正在处理"));
    }

    public Turn retry(UUID space, UUID folder, UUID id) {
        requireFolder(space, folder);
        var turn = repository.find(space, folder, id).orElseThrow(TopicQuestions::missing);
        if (!"failed".equals(turn.status())) return turn;
        for (var source : turn.sources()) {
            if (!source.bodyVersion().equals(captureSource(space, folder, source.resourceId()).bodyVersion())) {
                throw conflict("资料正文已更新，请重新提问");
            }
        }
        try {
            repository.retry(space, folder, id);
        } catch (DuplicateKeyException active) {
            throw conflict("此专题已有问题正在处理");
        }
        return repository.find(space, folder, id).orElseThrow(TopicQuestions::missing);
    }

    void work() {
        repository.expire();
        repository.claim().ifPresent(this::answer);
    }

    private void answer(TopicQuestionRepository.Job job) {
        var turn = job.turn();
        try {
            // 发送前再次检查专题关系和入队正文版本。模型使用本次检查的正文快照。
            var documents = turn.sources().stream().map(source -> authorizedDocument(job, source)).toList();
            var input = prompt.prepare(turn.question(), documents);
            var reply = models.generate(job.space(), new WorkspaceModels.Choice(turn.provider(), turn.model()),
                    TopicQuestionPrompt.INSTRUCTIONS, input.json());
            repository.finish(job, prompt.validate(reply.text(), input), reply.model(), null);
        } catch (ResponseStatusException changed) {
            repository.finish(job, null, null, new ChatModel.Failure("content_changed"));
        } catch (ChatModel.Failure failure) {
            repository.finish(job, null, null, failure);
        }
    }

    private TopicQuestionPrompt.Document authorizedDocument(TopicQuestionRepository.Job job, Source source) {
        repository.source(job.space(), job.folder(), source.resourceId()).orElseThrow(TopicQuestions::missing);
        var body = content.read(job.space(), source.resourceId());
        if (!"ready".equals(body.status()) || !source.bodyVersion().equals(body.bodyVersion())) {
            throw conflict("资料正文已更新");
        }
        return new TopicQuestionPrompt.Document(source, body.body());
    }

    private Source captureSource(UUID space, UUID folder, UUID id) {
        var option = repository.source(space, folder, id).orElseThrow(TopicQuestions::missing);
        var body = content.read(space, id);
        if (!"ready".equals(body.status()) || body.bodyVersion() == null) throw conflict("资料正文暂不可用");
        return new Source(id, option.title(), body.bodyVersion());
    }

    private void requireFolder(UUID space, UUID folder) {
        if (!repository.folderExists(space, folder)) throw missing();
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "专题或已选网页不可用");
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }

    public record Option(UUID id, String title) {}
    public record Options(List<Option> items, boolean hasMore, boolean configured) {}
    public record Request(UUID id, String question, List<UUID> resourceIds) {}
    public record Source(UUID resourceId, String title, String bodyVersion) {}
    public record Citation(Source source, int paragraph, String quote) {}
    public record Answer(String text, List<Citation> citations, boolean partial, boolean insufficient) {}
    public record Turn(UUID id, String question, List<Source> sources, String provider, String model, String status,
                       Answer answer, String errorCode, OffsetDateTime createdAt, OffsetDateTime retryAt, boolean retryable) {}
    public record History(List<Turn> turns, UUID nextCursor) {}
}
