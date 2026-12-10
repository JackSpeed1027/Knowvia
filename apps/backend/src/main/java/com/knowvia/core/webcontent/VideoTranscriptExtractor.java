package com.knowvia.core.webcontent;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

/** 调用独立视频工具，只接收已校验的 B 站来源及有界的纯文本转录。 */
@Component
class VideoTranscriptExtractor {
    private static final Set<String> PHASES = Set.of("video_audio", "video_transcribing");
    private static final Pattern SAFE_SOURCE = Pattern.compile("https://www\\.bilibili\\.com/video/BV[A-Za-z0-9]{10}/\\?p=[1-9][0-9]{0,3}");
    private static final int MAX_RESULT_BYTES = 1_048_576;
    private static final Duration TIMEOUT = Duration.ofMinutes(12);

    private final ObjectMapper json;
    private final String python;
    private final Path script;
    private final String model;

    VideoTranscriptExtractor(ObjectMapper json,
                            @Value("${knowvia.video.python:python}") String python,
                            @Value("${knowvia.video.script:tools/bilibili/transcribe.py}") String script,
                            @Value("${knowvia.video.model:small}") String model) {
        this.json = json;
        this.python = python;
        this.script = Path.of(script).toAbsolutePath();
        this.model = model;
    }

    Result extract(String url, Consumer<String> progress) {
        if (!Files.isRegularFile(script)) return Result.failure("video_tools_unavailable");
        Path directory = null;
        Process process = null;
        try {
            directory = Files.createTempDirectory("knowvia-video-");
            var builder = new ProcessBuilder(python, script.toString(), url, directory.toString(), model);
            // 子进程不继承后端配置或密钥。保留系统路径、系统运行目录与本地模型缓存所需信息。
            var env = builder.environment();
            env.keySet().removeIf(key -> !Set.of("PATH", "SYSTEMROOT", "WINDIR", "SYSTEMDRIVE", "USERPROFILE",
                    "LOCALAPPDATA", "APPDATA", "HOME", "TEMP", "TMP", "HF_HOME", "HF_HUB_CACHE")
                    .contains(key.toUpperCase(java.util.Locale.ROOT)));
            env.put("HF_HUB_OFFLINE", "1");
            env.put("PYTHONUTF8", "1");
            builder.redirectOutput(ProcessBuilder.Redirect.DISCARD).redirectError(ProcessBuilder.Redirect.DISCARD);
            process = builder.start();
            process.getOutputStream().close();
            long deadline = System.nanoTime() + TIMEOUT.toNanos();
            String previous = "";
            while (!process.waitFor(1, TimeUnit.SECONDS)) {
                if (System.nanoTime() >= deadline) return Result.failure("video_source_timeout");
                Path phaseFile = directory.resolve("phase");
                if (Files.exists(phaseFile)) {
                    String phase = Files.readString(phaseFile);
                    if (PHASES.contains(phase) && !phase.equals(previous)) {
                        progress.accept(phase);
                        previous = phase;
                    }
                }
            }
            Path resultFile = directory.resolve("result.json");
            if (process.exitValue() != 0 || !Files.isRegularFile(resultFile) || Files.size(resultFile) > MAX_RESULT_BYTES) {
                return Result.failure("video_processing_failed");
            }
            Result result = json.readValue(Files.readString(resultFile), Result.class);
            return result.validated();
        } catch (InterruptedException shutdown) {
            Thread.currentThread().interrupt();
            return Result.failure("worker_interrupted");
        } catch (IOException | IllegalArgumentException failure) {
            return Result.failure(process == null ? "video_tools_unavailable" : "video_processing_failed");
        } finally {
            if (process != null && process.isAlive()) {
                process.descendants().forEach(ProcessHandle::destroyForcibly);
                process.destroyForcibly();
            }
            if (directory != null) removeTemporaryFiles(directory);
        }
    }

    private static void removeTemporaryFiles(Path directory) {
        // 仅删除本次创建的唯一临时目录，默认不跟随符号链接。
        try (var paths = Files.walk(directory)) {
            for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) Files.deleteIfExists(path);
        } catch (IOException ignored) {
            // 清理失败不能覆盖用户可见的原始转写结果。
        }
    }

    record Segment(int second, String text) {}

    record Result(String title, String author, String description, String sourceUrl, String source,
                  List<Segment> segments, String error) {
        static Result failure(String code) {
            return new Result(null, null, null, null, null, null, code);
        }

        Result validated() {
            if (error != null) return error.matches("video_[a-z_]+") ? this : failure("video_processing_failed");
            if (sourceUrl == null || !SAFE_SOURCE.matcher(sourceUrl).matches()
                    || !("video_asr".equals(source) || "video_subtitle".equals(source))
                    || segments == null || segments.isEmpty() || segments.size() > 4000
                    || segments.stream().anyMatch(row -> row == null || row.second() < 0 || row.second() > 86400
                        || row.text() == null || row.text().isBlank() || row.text().length() > 4000
                        || row.text().contains("\n") || row.text().contains("\r"))) {
                return failure("video_processing_failed");
            }
            return this;
        }

        HtmlArticleParser.Article article() {
            String body = segments.stream().map(row -> "[t=" + row.second() + "] " + row.text())
                    .collect(java.util.stream.Collectors.joining("\n\n"));
            return new HtmlArticleParser.Article(limit(title, 300), body, "video", limit(author, 300),
                    null, List.of(), limit(description, 600), null);
        }

        private static String limit(String value, int max) {
            if (value == null) return null;
            return value.codePoints().limit(max).collect(StringBuilder::new,
                    StringBuilder::appendCodePoint, StringBuilder::append).toString();
        }
    }
}
