package com.knowvia.core.notes;

import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import com.knowvia.core.webcontent.WebContentService;
import com.knowvia.core.reading.ResourceQuestions;
import com.knowvia.core.reading.ReadingAssistanceService;
import com.knowvia.core.reading.TopicQuestions;
import com.knowvia.core.reading.VideoVisualReports;
import com.knowvia.core.webcontent.VideoSources;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** 正式笔记与原文摘录。调用方从会话校验空间及来源资料的归属。 */
@Service
public class WorkspaceNotes {
    private final NoteRepository notes;
    private final WebContentService content;
    private final ReadingAssistanceService reading;
    private final VideoVisualReports visualReports;

    WorkspaceNotes(NoteRepository notes, WebContentService content, ReadingAssistanceService reading, VideoVisualReports visualReports) {
        this.notes = notes;
        this.content = content;
        this.reading = reading;
        this.visualReports = visualReports;
    }

    public List<Summary> list(UUID space) {
        return notes.list(space);
    }

    public List<Summary> listInFolder(UUID space, UUID folder) {
        return notes.listInFolder(space, folder);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Detail detail(UUID space, UUID id) {
        return new Detail(note(space, id), notes.excerpts(space, id));
    }

    @Transactional
    public Note create(UUID space, Create input) {
        if (input.id() == null) throw invalid();
        return create(space, input.id(), title(input.title()), markdown(input.markdown()));
    }

    private Note create(UUID space, UUID id, String title, String markdown) {
        var inserted = notes.create(space, id, title, markdown);
        if (inserted.isEmpty()) return note(space, id);
        notes.snapshot(space, inserted.get());
        return inserted.get();
    }

    public QuestionDraft questionDraft(UUID space, UUID resource, String sourceTitle, ResourceQuestions.Turn turn) {
        var answer = completedAnswer(turn);
        var source = content.read(space, resource);
        var markdown = new StringBuilder("## 问题\n\n").append(turn.question())
                .append("\n\n## 回答\n\n").append(answer.text());
        if (!answer.citations().isEmpty()) {
            appendCitations(markdown, answer.citations());
        }
        return new QuestionDraft(draftTitle(turn.question()), markdown.toString(), displayTitle(sourceTitle, source),
                answer.citations(), !turn.bodyVersion().equals(source.bodyVersion()));
    }

    public TopicDraft topicDraft(UUID space, String folderName, TopicQuestions.Turn turn) {
        var answer = topicAnswer(turn);
        var markdown = new StringBuilder("## 问题\n\n").append(turn.question())
                .append("\n\n## 回答\n\n").append(answer.text());
        if (answer.insufficient()) markdown.append("\n\n当前可核验的证据不足以支持跨资料比较。");
        if (answer.partial()) markdown.append("\n\n本次回答依据各篇网页的部分正文。");
        var citations = answer.citations().stream().map(citation -> {
            var source = citation.source();
            var current = content.read(space, source.resourceId());
            return new TopicDraftCitation(source.title(), citation.paragraph(), citation.quote(),
                    !"ready".equals(current.status()) || !source.bodyVersion().equals(current.bodyVersion()));
        }).toList();
        if (!citations.isEmpty()) {
            markdown.append("\n\n## 原文依据");
            for (var citation : citations) {
                markdown.append("\n\n").append(citation.sourceTitle()).append(" · 第 ").append(citation.paragraph())
                        .append(" 段\n\n> ").append(citation.quote().replace("\n", "\n> "));
            }
        }
        return new TopicDraft(draftTitle(turn.question()), markdown.toString(), folderName, citations);
    }

    @Transactional
    public Note saveTopicDraft(UUID space, UUID folder, TopicQuestions.Turn turn, Create input) {
        if (input.id() == null) throw invalid();
        var answer = topicAnswer(turn);
        // 笔记、专题归属、初始版本与多来源引文同一次提交。重发时直接返回已创建的笔记。
        UUID id = derivedId("topic-note:" + folder + ":" + turn.id() + ":" + input.id());
        var inserted = notes.create(space, folder, id, title(input.title()), markdown(input.markdown()));
        if (inserted.isEmpty()) return note(space, id);
        notes.snapshot(space, inserted.get());
        for (int index = 0; index < answer.citations().size(); index++) {
            var citation = answer.citations().get(index);
            var source = citation.source();
            var excerpt = new Excerpt(source.resourceId(), derivedId("topic-excerpt:" + id + ":" + index),
                    source.bodyVersion(), citation.paragraph(), citation.quote(), source.title(),
                    notes.sourceUrl(space, source.resourceId()), false);
            if (!notes.append(space, id, excerpt)) throw conflict();
        }
        return note(space, id);
    }

    private static TopicQuestions.Answer topicAnswer(TopicQuestions.Turn turn) {
        if (!"ready".equals(turn.status()) || turn.answer() == null || turn.answer().text().isBlank()) throw conflict();
        return turn.answer();
    }

    private static String draftTitle(String input) {
        String question = input.strip().replaceAll("\\s+", " ");
        int end = Math.min(160, question.length());
        if (end < question.length() && Character.isHighSurrogate(question.charAt(end - 1))) end--;
        return question.substring(0, end);
    }

    @Transactional
    public Note saveQuestionDraft(UUID space, UUID resource, String sourceTitle, String url,
                                  ResourceQuestions.Turn turn, SourceCreate input) {
        if (input.id() == null) throw invalid();
        var answer = completedAnswer(turn);
        // 同一草稿重复提交命中同一笔记，但不同资料、问答或草稿使用独立标识。
        UUID noteId = derivedId("question-note:" + resource + ":" + turn.id() + ":" + input.id());
        return saveSourceDraft(space, resource, noteId, turn.bodyVersion(), sourceTitle, url, answer.citations(), input);
    }

    public QuestionDraft videoSummaryDraft(UUID space, UUID resource, String version, String title) {
        var source = content.read(space, resource);
        var view = reading.read(space, resource);
        if (!"video".equals(source.kind()) || !version.equals(source.bodyVersion())
                || !version.equals(view.currentBodyVersion()) || !"ready".equals(view.status()) || view.result() == null) {
            throw conflict();
        }
        var result = view.result();
        var citations = result.points().stream().flatMap(point -> {
            var position = VideoSources.locate(source, point.paragraph());
            if (position == null) return java.util.stream.Stream.empty();
            String quote = position.text().codePoints().limit(200).collect(StringBuilder::new,
                    StringBuilder::appendCodePoint, StringBuilder::append).toString();
            return java.util.stream.Stream.of(new ResourceQuestions.Citation(point.paragraph(), quote,
                    position.url(), position.timestamp()));
        }).distinct().toList();
        if (citations.isEmpty()) throw conflict();
        String sourceTitle = displayTitle(title, source);
        var markdown = new StringBuilder("## 视频梗概\n\n").append(result.summary()).append("\n\n## 重点");
        result.points().forEach(point -> markdown.append("\n- ").append(point.text()));
        if (result.partial()) markdown.append("\n\n本摘要仅覆盖视频转录的开头部分。");
        visualReports.appendMarkdown(markdown, space, resource, version);
        appendCitations(markdown, citations);
        return new QuestionDraft(draftTitle(sourceTitle), markdown.toString(), sourceTitle, citations, false);
    }

    @Transactional
    public Note saveVideoSummaryDraft(UUID space, UUID resource, String version, String sourceTitle, String url, SourceCreate input) {
        if (input.id() == null) throw invalid();
        // 结果过期时拒绝创建；已完成的原请求仍可幂等返回。
        UUID noteId = derivedId("video-summary-note:" + resource + ":" + version + ":" + input.id());
        var existing = notes.find(space, noteId);
        if (existing.isPresent()) return existing.get();
        var draft = videoSummaryDraft(space, resource, version, sourceTitle);
        return saveSourceDraft(space, resource, noteId, version, draft.sourceTitle(), url, draft.citations(), input);
    }

    private Note saveSourceDraft(UUID space, UUID resource, UUID noteId, String version, String sourceTitle, String url,
                                 List<ResourceQuestions.Citation> citations, SourceCreate input) {
        // 目标专题由控制器验证归属；专题、笔记首版本和引文在同一事务写入。
        var inserted = notes.create(space, input.folderId(), noteId, title(input.title()), markdown(input.markdown()));
        if (inserted.isEmpty()) return note(space, noteId);
        var saved = inserted.get();
        notes.snapshot(space, saved);
        if (citations.isEmpty()) return saved;
        String capturedTitle = displayTitle(sourceTitle, content.read(space, resource));
        // 只持久化服务端已核验的引文。它们保留原正文版本，即使正文后来更新。
        for (int index = 0; index < citations.size(); index++) {
            var citation = citations.get(index);
            var excerpt = new Excerpt(resource, derivedId("question-excerpt:" + noteId + ":" + index), version,
                    citation.paragraph(), citation.quote(), capturedTitle,
                    citation.sourceUrl() == null ? url : citation.sourceUrl(), false);
            if (!notes.append(space, noteId, excerpt)) throw conflict();
        }
        return note(space, noteId);
    }

    private static void appendCitations(StringBuilder markdown, List<ResourceQuestions.Citation> citations) {
        markdown.append("\n\n## 原文依据");
        for (var citation : citations) {
            markdown.append("\n\n");
            if (citation.sourceUrl() == null) markdown.append("第 ").append(citation.paragraph()).append(" 段");
            else markdown.append("[").append(citation.timestamp()).append("](").append(citation.sourceUrl()).append(")");
            markdown.append("\n\n> ").append(citation.quote().replace("\n", "\n> "));
        }
    }

    private static ResourceQuestions.Answer completedAnswer(ResourceQuestions.Turn turn) {
        if (!"ready".equals(turn.status()) || turn.answer() == null) throw conflict();
        return turn.answer();
    }

    private static UUID derivedId(String value) {
        return UUID.nameUUIDFromBytes(value.getBytes(StandardCharsets.UTF_8));
    }

    private static String displayTitle(String title, WebContentService.Content source) {
        return title.startsWith("http") && source.title() != null ? source.title() : title;
    }

    @Transactional
    public Note save(UUID space, UUID id, Edit input) {
        var edit = new Edit(input.version(), title(input.title()), markdown(input.markdown()));
        var saved = notes.save(space, id, edit);
        if (saved.isPresent()) {
            notes.snapshot(space, saved.get());
            return saved.get();
        }
        var current = note(space, id);
        // 回传相同内容的幂等结果。不同内容必须由编辑器展示冲突。
        if (current.title().equals(edit.title()) && current.markdown().equals(edit.markdown())) return current;
        throw conflict();
    }

    public List<VersionSummary> versions(UUID space, UUID id, long before) {
        note(space, id);
        return notes.versions(space, id, before);
    }

    public Snapshot version(UUID space, UUID id, long version) {
        return notes.version(space, id, version).orElseThrow(WorkspaceNotes::missing);
    }

    @Transactional
    public UUID capture(UUID space, UUID resource, String title, String url, Capture input) {
        if (input.id() == null || input.quote() == null || input.quote().isBlank()
                || input.quote().length() > 1000 || input.paragraph() < 1) throw invalid();
        var duplicate = notes.capturedNote(space, input.id(), resource);
        if (duplicate.isPresent()) return duplicate.get();
        var source = content.read(space, resource);
        if (source.bodyVersion() == null || !source.bodyVersion().equals(input.bodyVersion())) throw conflict();
        var paragraphs = source.body().split("\n\n", -1);
        if (input.paragraph() > paragraphs.length || !paragraphs[input.paragraph() - 1].contains(input.quote())) throw invalid();
        // 新建目标笔记和首条摘录在同一个事务。重复 POST 返回已有目标。
        UUID target = input.noteId() == null ? create(space, input.id(), title(input.newTitle()), "").id()
                : note(space, input.noteId()).id();
        String sourceTitle = displayTitle(title, source);
        var excerpt = new Excerpt(resource, input.id(), input.bodyVersion(), input.paragraph(), input.quote(), sourceTitle, url, true);
        if (!notes.append(space, target, excerpt)) {
            UUID existing = notes.capturedNote(space, input.id(), resource).orElseThrow(WorkspaceNotes::conflict);
            if (!target.equals(existing)) throw conflict();
            return existing;
        }
        return target;
    }

    private Note note(UUID space, UUID id) {
        return notes.find(space, id).orElseThrow(WorkspaceNotes::missing);
    }

    private static String title(String text) {
        if (text == null || text.isBlank() || text.strip().length() > 160 || text.indexOf(0) >= 0) throw invalid();
        return text.strip();
    }

    private static String markdown(String body) {
        if (body == null || body.length() > 200_000 || body.indexOf(0) >= 0) throw invalid();
        return body;
    }

    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND);
    }

    private static ResponseStatusException conflict() {
        return new ResponseStatusException(HttpStatus.CONFLICT);
    }

    public record Note(UUID id, String title, String markdown, long version, OffsetDateTime updatedAt, UUID folderId) {}
    public record Summary(UUID id, String title, long version, OffsetDateTime updatedAt) {}
    public record Detail(Note note, List<Excerpt> excerpts) {}
    public record Create(UUID id, String title, String markdown) {}
    public record SourceCreate(UUID id, String title, String markdown, UUID folderId) {}
    public record Edit(long version, String title, String markdown) {}
    public record VersionSummary(long version, OffsetDateTime savedAt) {}
    public record Snapshot(String title, String markdown) {}
    public record Excerpt(UUID resourceId, UUID id, String bodyVersion, int paragraph, String quote,
                          String sourceTitle, String sourceUrl, boolean currentSource) {}
    public record Capture(UUID id, UUID noteId, String newTitle, String bodyVersion, int paragraph, String quote) {}
    public record QuestionDraft(String title, String markdown, String sourceTitle,
                                List<ResourceQuestions.Citation> citations, boolean historicalSource) {}
    public record TopicDraft(String title, String markdown, String folderName, List<TopicDraftCitation> citations) {}
    public record TopicDraftCitation(String sourceTitle, int paragraph, String quote, boolean historicalSource) {}
}
