package com.knowvia.core.reading;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

/** 只向本地 Python 传已核验的分 P 与少量候选时间，不传模型密钥。 */
@Component
class VideoFrameCapture {
    private static final int IMAGE_LIMIT = 300 * 1024;
    private final ObjectMapper json;
    private final String python;
    private final Path script;

    VideoFrameCapture(ObjectMapper json, @Value("${knowvia.video.python:python}") String python,
                      @Value("${knowvia.video.script:tools/bilibili/transcribe.py}") String transcriptScript) {
        this.json = json;
        this.python = python;
        this.script = Path.of(transcriptScript).toAbsolutePath().resolveSibling("visual_report.py");
    }

    Result capture(String source, List<VideoVisualReports.Candidate> candidates) {
        if (!Files.isRegularFile(script)) return new Result(List.of(), "visual_tools_unavailable");
        Path folder = null;
        Process process = null;
        try {
            folder = Files.createTempDirectory("knowvia-visual-");
            Files.writeString(folder.resolve("request.json"), json.writeValueAsString(Map.of("source", source, "candidates", candidates)));
            var builder = new ProcessBuilder(python, script.toString(), folder.toString());
            builder.environment().keySet().removeIf(name -> !Set.of("PATH", "SYSTEMROOT", "WINDIR", "SYSTEMDRIVE",
                    "USERPROFILE", "HOME", "APPDATA", "LOCALAPPDATA", "TEMP", "TMP").contains(name.toUpperCase(Locale.ROOT)));
            builder.environment().put("PYTHONUTF8", "1");
            builder.redirectOutput(ProcessBuilder.Redirect.DISCARD).redirectError(ProcessBuilder.Redirect.DISCARD);
            process = builder.start();
            boolean done = process.waitFor(180, TimeUnit.SECONDS);
            if (!done) return new Result(List.of(), "visual_capture_timeout");
            Path response = folder.resolve("result.json");
            if (process.exitValue() != 0 || !Files.isRegularFile(response) || Files.size(response) > 8192) {
                return new Result(List.of(), "visual_capture_failed");
            }
            var reply = json.readTree(Files.readString(response));
            String error = reply.path("error").asString("");
            if (error.matches("visual_[a-z_]+")) return new Result(List.of(), error);
            var frames = new ArrayList<Frame>();
            for (var node : reply.path("frames")) {
                int index = node.path("candidate").asInt(-1);
                int time = node.path("millis").asInt(-1);
                if (index < 0 || index >= candidates.size() || time < 0 || time >= 3_600_000) continue;
                var target = candidates.get(index);
                if (time < target.second() * 1000 - 80 || time > (target.second() + 3) * 1000) continue;
                Path file = folder.resolve("frame-" + index + ".jpg");
                if (!Files.isRegularFile(file) || Files.size(file) > IMAGE_LIMIT) continue;
                byte[] data = Files.readAllBytes(file);
                if (data.length < 4 || data[0] != (byte) 0xff || data[1] != (byte) 0xd8
                        || data[data.length - 2] != (byte) 0xff || data[data.length - 1] != (byte) 0xd9) continue;
                frames.add(new Frame(target, time, Base64.getEncoder().encodeToString(data), null));
                if (frames.size() == 4) break;
            }
            return new Result(List.copyOf(frames), frames.isEmpty() ? "visual_no_distinct_frame" : null);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            return new Result(List.of(), "visual_capture_failed");
        } catch (IOException failure) {
            return new Result(List.of(), process == null ? "visual_tools_unavailable" : "visual_capture_failed");
        } finally {
            if (process != null && process.isAlive()) {
                process.descendants().forEach(ProcessHandle::destroyForcibly);
                process.destroyForcibly();
            }
            if (folder != null) cleanup(folder);
        }
    }

    private static void cleanup(Path folder) {
        // 只回收本次独占临时目录中的轨道、截图和进程交换文件。
        try (var paths = Files.walk(folder)) {
            for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) Files.deleteIfExists(path);
        } catch (IOException ignored) {
            // 本机文件仍在释放时，不覆盖已经返回的任务结果。
        }
    }

    record Frame(VideoVisualReports.Candidate candidate, int millis, String jpeg, String description) {}
    record Result(List<Frame> frames, String error) {}
}
