package com.knowvia.core.webcontent;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.function.Predicate;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

/** 调用独立视频工具，只接收已校验的 B 站来源及有界的纯文本转录。 */
@Component
class VideoTranscriptExtractor {
    private static final Set<String> PHASES = Set.of("video_audio", "video_transcribing", "video_cloud_upload",
            "video_cloud_queued", "video_cloud_running");
    private static final Pattern SAFE_SOURCE = Pattern.compile("https://www\\.bilibili\\.com/video/BV[A-Za-z0-9]{10}/\\?p=[1-9][0-9]{0,3}");
    private static final int MAX_RESULT_BYTES = 1_048_576;
    private static final Duration TIMEOUT = Duration.ofMinutes(45);
    private static final long HEARTBEAT = Duration.ofSeconds(20).toNanos();
    private static final Pattern AUDIO_CACHE_FILE = Pattern.compile("[0-9a-f-]{36}_[0-9a-f-]{36}\\.audio(?:\\.knowvia-video-[0-9]+\\.part)?");
    private final Path cacheRoot = Path.of(System.getProperty("java.io.tmpdir"), "knowvia-video-resume");
    private Instant lastCleanup = Instant.EPOCH;

    private final ObjectMapper json;
    private final String python;
    private final Path script;
    private final String model;
    private final CloudVideoSettings cloud;

    VideoTranscriptExtractor(ObjectMapper json,
                            CloudVideoSettings cloud,
                            @Value("${knowvia.video.python:python}") String python,
                            @Value("${knowvia.video.script:tools/bilibili/transcribe.py}") String script,
                            @Value("${knowvia.video.model:small}") String model) {
        this.json = json;
        this.cloud = cloud;
        this.python = python;
        this.script = Path.of(script).toAbsolutePath();
        this.model = model;
    }

    Result extract(WebContentRepository.Job job, Predicate<Progress> progress) {
        if (!Files.isRegularFile(script)) return Result.failure("video_tools_unavailable");
        boolean cloudJob = "cloud".equals(job.mode());
        if (cloudJob && !cloud.enabled()) return Result.failure("video_cloud_unavailable");
        Path directory = null;
        Process process = null;
        try {
            directory = Files.createTempDirectory("knowvia-video-");
            if (job.checkpoint() != null) Files.writeString(directory.resolve("resume.json"), job.checkpoint());
            Path cache = cacheFile(job);
            if (Files.isSymbolicLink(cacheRoot)) return Result.failure("video_tools_unavailable");
            if (cacheRoot.getFileSystem().supportedFileAttributeViews().contains("posix")) {
                Files.createDirectories(cacheRoot, java.nio.file.attribute.PosixFilePermissions.asFileAttribute(
                        java.nio.file.attribute.PosixFilePermissions.fromString("rwx------")));
            } else Files.createDirectories(cacheRoot);
            String mode = job.mode() != null ? job.mode() : cloud.enabled() ? "probe" : "local";
            var builder = new ProcessBuilder(python, script.toString(), job.url(), directory.toString(), model,
                    cache.toString(), mode, String.valueOf(job.duration() == null ? 0 : job.duration()));
            // 子进程不继承后端配置或密钥。保留系统路径、系统运行目录与本地模型缓存所需信息。
            var env = builder.environment();
            env.keySet().removeIf(key -> !Set.of("PATH", "SYSTEMROOT", "WINDIR", "SYSTEMDRIVE", "USERPROFILE",
                    "LOCALAPPDATA", "APPDATA", "HOME", "TEMP", "TMP", "HF_HOME", "HF_HUB_CACHE")
                    .contains(key.toUpperCase(java.util.Locale.ROOT)));
            env.put("HF_HUB_OFFLINE", "1");
            env.put("PYTHONUTF8", "1");
            if (cloudJob) {
                // 仅已授权的快转进程得到独立凭据，普通取源和本机转写都不可见。
                env.put("KNOWVIA_FUN_ASR_KEY", cloud.secret());
                env.put("KNOWVIA_FUN_ASR_WORKSPACE", cloud.workspace());
            }
            builder.redirectOutput(ProcessBuilder.Redirect.DISCARD).redirectError(ProcessBuilder.Redirect.DISCARD);
            process = builder.start();
            process.getOutputStream().close();
            long deadline = System.nanoTime() + TIMEOUT.toNanos();
            long heartbeatAt = System.nanoTime() + HEARTBEAT;
            String phase = null;
            Progress previous = new Progress(null, null);
            while (!process.waitFor(1, TimeUnit.SECONDS)) {
                if (System.nanoTime() >= deadline) return Result.failure("video_source_timeout");
                Path phaseFile = directory.resolve("phase");
                if (Files.exists(phaseFile)) {
                    String value = Files.readString(phaseFile);
                    if (PHASES.contains(value)) phase = value;
                }
                var checkpoint = checkpoint(directory, previous.checkpoint(), cloudJob);
                var current = new Progress(phase, checkpoint);
                if (!current.equals(previous) || System.nanoTime() >= heartbeatAt) {
                    // 只有当前持有租约的后台进程可以推进。被其他进程接管时立即退出。
                    if (!progress.test(new Progress(phase, java.util.Objects.equals(checkpoint, previous.checkpoint()) ? null : checkpoint))) {
                        return Result.failure("worker_interrupted");
                    }
                    if (cloudJob && checkpoint != null) acknowledgeCloudCheckpoint(directory, checkpoint);
                    previous = current;
                    heartbeatAt = System.nanoTime() + HEARTBEAT;
                }
            }
            String finalCheckpoint = checkpoint(directory, previous.checkpoint(), cloudJob);
            if (!java.util.Objects.equals(finalCheckpoint, previous.checkpoint())
                    && !progress.test(new Progress(phase, finalCheckpoint))) return Result.failure("worker_interrupted");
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

    private Path cacheFile(WebContentRepository.Job job) {
        // 路径仅由服务端工作空间与资料 UUID 生成，浏览器不能指定其他文件。
        return cacheRoot.resolve(job.workspaceId() + "_" + job.resourceId() + ".audio");
    }

    void clearAudio(WebContentRepository.Job job) {
        try {
            Files.deleteIfExists(cacheFile(job));
        } catch (IOException ignored) {
            // 已完成的转录不依赖音轨，过期缓存仍可由周期清理回收。
        }
    }

    void pruneAudio() {
        Instant now = Instant.now();
        if (lastCleanup.plus(Duration.ofHours(1)).isAfter(now)) return;
        lastCleanup = now;
        if (!Files.isDirectory(cacheRoot, java.nio.file.LinkOption.NOFOLLOW_LINKS)) return;
        try (var paths = Files.list(cacheRoot)) {
            for (Path path : paths.filter(file -> AUDIO_CACHE_FILE.matcher(file.getFileName().toString()).matches()).toList()) {
                try {
                    if (Files.isRegularFile(path, java.nio.file.LinkOption.NOFOLLOW_LINKS)
                            && Files.getLastModifiedTime(path).toInstant().plus(Duration.ofDays(1)).isBefore(now)) {
                        Files.deleteIfExists(path);
                    }
                } catch (IOException ignored) {
                    // 仅清理由本机视频适配器生成的过期音轨，单个文件被占用不阻塞任务。
                }
            }
        } catch (IOException ignored) {
            // 暂时无法检查缓存不会影响视频任务。
        }
    }

    private String checkpoint(Path directory, String previous, boolean cloudJob) {
        Path file = directory.resolve("checkpoint.json");
        try {
            if (!Files.isRegularFile(file) || Files.size(file) > MAX_RESULT_BYTES) return previous;
            String data = Files.readString(file);
            if (data.equals(previous)) return previous;
            var value = json.readTree(data);
            if (cloudJob) {
                return value.path("token").asString("").matches("[a-f0-9]{32}")
                        && value.path("cloudState").asString("").matches("submitting|accepted|rejected") ? data : previous;
            }
            int total = value.path("total").asInt(-1);
            int completed = value.path("completed").asInt(-1);
            return total > 0 && total <= 3600 && completed >= 0 && completed <= total
                    && value.path("segments").isArray() && value.path("fingerprint").isString() ? data : previous;
        } catch (IOException | tools.jackson.core.JacksonException ignored) {
            // Windows 上读文件与原子替换相撞时沿用最近已读取的检查点。
            return previous;
        }
    }

    private void acknowledgeCloudCheckpoint(Path directory, String checkpoint) throws IOException {
        // 供应商提交前先等待数据库确认。进程中断时有标记可拦截不确定状态的重复计费。
        String token = json.readTree(checkpoint).path("token").asString();
        Files.writeString(directory.resolve("cloud-ack"), token);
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
    record Progress(String phase, String checkpoint) {}

    record Result(String title, String author, String description, String sourceUrl, String source,
                  List<Segment> segments, String error, Integer duration, Integer usageMs) {
        static Result failure(String code) {
            return new Result(null, null, null, null, null, null, code, null, null);
        }

        Result validated() {
            if (error != null) return error.matches("video_[a-z_]+") ? this : failure("video_processing_failed");
            if (sourceUrl == null || !SAFE_SOURCE.matcher(sourceUrl).matches()) return failure("video_processing_failed");
            if ("video_choice".equals(source)) {
                return duration != null && duration > 0 && duration <= 3600 ? this : failure("video_processing_failed");
            }
            if (!Set.of("video_asr", "video_subtitle", "video_cloud_asr").contains(source == null ? "" : source)
                    || (usageMs != null && (usageMs < 0 || usageMs > 3_602_000))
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
