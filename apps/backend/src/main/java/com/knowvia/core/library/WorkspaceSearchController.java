package com.knowvia.core.library;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** 正式空间的关键词搜索入口，沿用资料库的所有者校验。 */
@RestController
@RequestMapping("/api/v1/workspaces/{space}")
class WorkspaceSearchController {
    private static final int LIMIT = 50;
    private final LibraryService library;
    private final WorkspaceSearchRepository search;

    WorkspaceSearchController(LibraryService library, WorkspaceSearchRepository search) {
        this.library = library;
        this.search = search;
    }

    @GetMapping("/search")
    Results find(@PathVariable UUID space, @RequestParam String q,
                 @RequestParam(defaultValue = "all") String type, Authentication auth) {
        library.requireWorkspace(space, auth.getName());
        String keyword = q.strip();
        if (keyword.isEmpty() || keyword.length() > 100 || keyword.indexOf(0) >= 0
                || !List.of("all", "resource", "note").contains(type)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "请填写 1 到 100 字的关键词并选择有效类型");
        }
        var hits = search.find(space, keyword, type, LIMIT + 1);
        return new Results(hits.stream().limit(LIMIT).toList(), hits.size() > LIMIT);
    }

    record Results(List<WorkspaceSearchRepository.Hit> items, boolean hasMore) {}
}
