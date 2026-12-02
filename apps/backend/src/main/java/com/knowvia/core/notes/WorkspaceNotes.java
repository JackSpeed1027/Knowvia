package com.knowvia.core.notes;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import com.knowvia.core.webcontent.WebContentService;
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

    WorkspaceNotes(NoteRepository notes, WebContentService content) {
        this.notes = notes;
        this.content = content;
    }

    public List<Summary> list(UUID space) {
        return notes.list(space);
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
        String sourceTitle = title.startsWith("http") && source.title() != null ? source.title() : title;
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

    public record Note(UUID id, String title, String markdown, long version, OffsetDateTime updatedAt) {}
    public record Summary(UUID id, String title, long version, OffsetDateTime updatedAt) {}
    public record Detail(Note note, List<Excerpt> excerpts) {}
    public record Create(UUID id, String title, String markdown) {}
    public record Edit(long version, String title, String markdown) {}
    public record VersionSummary(long version, OffsetDateTime savedAt) {}
    public record Snapshot(String title, String markdown) {}
    public record Excerpt(UUID resourceId, UUID id, String bodyVersion, int paragraph, String quote,
                          String sourceTitle, String sourceUrl, boolean currentSource) {}
    public record Capture(UUID id, UUID noteId, String newTitle, String bodyVersion, int paragraph, String quote) {}
}
