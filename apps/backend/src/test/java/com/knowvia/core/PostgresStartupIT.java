package com.knowvia.core;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.context.ConfigurableWebServerApplicationContext;
import org.springframework.jdbc.core.simple.JdbcClient;

import static org.assertj.core.api.Assertions.assertThat;

class PostgresStartupIT {

    @Test
    void migratesAnEmptySchemaAndStartsAgainWithoutDuplicatingMigration() throws Exception {
        // Use a fresh schema each run. Keep existing schemas and data intact.
        String schema = "b1_it_" + UUID.randomUUID().toString().replace("-", "");

        try (var first = start(schema)) {
            assertDatabaseAndHealth(first, schema);
        }
        try (var second = start(schema)) {
            assertDatabaseAndHealth(second, schema);
        }
    }

    private ConfigurableWebServerApplicationContext start(String schema) {
        return start(schema, "latest");
    }

    @Test
    void migratesExistingDeepSeekRowsWithoutChangingTheirCiphertext() {
        // 在隔离的 V9 schema 写入旧结构，再启动最新应用执行真实 Flyway 升级。
        String schema = "model_upgrade_it_" + UUID.randomUUID().toString().replace("-", "");
        var account = UUID.randomUUID();
        var space = UUID.randomUUID();
        byte[] original = { 9, 3, 85, 12 };
        try (var legacy = start(schema, "9")) {
            var jdbc = legacy.getBean(JdbcClient.class);
            jdbc.sql("""
                    INSERT INTO app_user(id, email, normalized_email, password_hash)
                    VALUES (:id, 'legacy@example.test', 'legacy@example.test', 'fixture')
                    """).param("id", account).update();
            jdbc.sql("INSERT INTO workspace(id, owner_user_id, name) VALUES (:id, :owner, '旧空间')")
                    .param("id", space).param("owner", account).update();
            jdbc.sql("INSERT INTO workspace_model_credential(workspace_id, encrypted_key) VALUES (:id, :ciphertext)")
                    .param("id", space).param("ciphertext", original).update();
        }
        try (var upgraded = start(schema)) {
            var jdbc = upgraded.getBean(JdbcClient.class);
            var stored = jdbc.sql("""
                    SELECT c.encrypted_key FROM workspace_model_credential c
                    JOIN workspace_model_selection s ON s.workspace_id=c.workspace_id AND s.provider=c.provider
                    WHERE c.workspace_id=:id AND c.provider='deepseek' AND c.model IS NULL
                    """).param("id", space).query((row, index) -> row.getBytes(1)).single();
            assertThat(stored).containsExactly(original);
        }
    }

    @Test
    void upgradesExistingCloudReservationsWithoutChangingVideoContent() {
        // 在真实 V21 表结构回放已完成、明确失败和等待供应商确认的三类旧记录。
        String schema = "minute_pack_upgrade_it_" + UUID.randomUUID().toString().replace("-", "");
        var user = UUID.randomUUID();
        var space = UUID.randomUUID();
        try (var old = start(schema, "21")) {
            var jdbc = old.getBean(JdbcClient.class);
            jdbc.sql("""
                    INSERT INTO app_user(id,email,normalized_email,password_hash)
                    VALUES (:id,'video@example.test','video@example.test','fixture')
                    """).param("id", user).update();
            jdbc.sql("INSERT INTO workspace(id,owner_user_id,name) VALUES (:id,:owner,'旧快转空间')")
                    .param("id", space).param("owner", user).update();
            for (String scenario : java.util.List.of("completed", "failed", "pending")) {
                var resource = UUID.randomUUID();
                jdbc.sql("""
                        INSERT INTO resource(id,workspace_id,url,normalized_url,url_hash,title)
                        VALUES (:id,:space,:url,:url,:title,:title)
                        """).param("id", resource).param("space", space)
                        .param("url", "https://example.test/" + scenario).param("title", scenario).update();
                boolean done = "completed".equals(scenario);
                jdbc.sql("""
                        INSERT INTO web_content(resource_id,workspace_id,status,body,video_mode,video_phase,
                            video_cloud_reserved_seconds,video_cloud_usage_ms,video_cloud_checkpoint)
                        VALUES (:id,:space,:status,:body,'cloud',:phase,75,:usage,CAST(:checkpoint AS jsonb))
                        """).param("id", resource).param("space", space).param("status", done ? "ready" : "failed")
                        .param("body", done ? "旧视频转录" : null, java.sql.Types.VARCHAR)
                        .param("phase", done ? "video_cloud_asr" : null, java.sql.Types.VARCHAR)
                        .param("usage", done ? 24_500 : null, java.sql.Types.INTEGER)
                        .param("checkpoint", "pending".equals(scenario) ? "{\"cloudState\":\"accepted\"}" : null,
                                java.sql.Types.VARCHAR).update();
            }
        }
        try (var upgraded = start(schema)) {
            var values = upgraded.getBean(JdbcClient.class).sql("""
                    SELECT r.title,w.video_cloud_reserved_seconds,w.video_cloud_settled_seconds,COALESCE(w.body,'') AS body
                    FROM web_content w JOIN resource r ON r.id=w.resource_id AND r.workspace_id=w.workspace_id
                    WHERE w.workspace_id=:space ORDER BY r.title
                    """).param("space", space).query((row, index) -> java.util.List.of(row.getString("title"),
                            row.getInt("video_cloud_reserved_seconds"), row.getInt("video_cloud_settled_seconds"),
                            row.getString("body"))).list();
            assertThat(values).containsExactly(java.util.List.of("completed", 0, 25, "旧视频转录"),
                    java.util.List.of("failed", 0, 0, ""), java.util.List.of("pending", 75, 0, ""));
        }
    }

    private ConfigurableWebServerApplicationContext start(String schema, String target) {
        return (ConfigurableWebServerApplicationContext) new SpringApplicationBuilder(KnowviaApplication.class)
                .web(WebApplicationType.SERVLET)
                .profiles("local")
                .run("--server.port=0", "--spring.flyway.schemas=" + schema,
                        "--spring.datasource.hikari.schema=" + schema, "--spring.flyway.target=" + target,
                        "--knowvia.web-content.worker-enabled=false", "--knowvia.reading-assistance.worker-enabled=false",
                        "--knowvia.resource-questions.worker-enabled=false", "--knowvia.topic-questions.worker-enabled=false");
    }

    private void assertDatabaseAndHealth(ConfigurableWebServerApplicationContext context, String schema) throws Exception {
        var jdbc = context.getBean(JdbcClient.class);
        var database = jdbc.sql("select current_setting('server_version_num')").query(Integer.class).single();
        assertThat(database).isBetween(180000, 189999);
        var tables = jdbc.sql("select table_name from information_schema.tables where table_schema = :schema")
                .param("schema", schema)
                .query(String.class)
                .list();
        assertThat(tables).contains("app_user", "workspace", "email_verification_token", "spring_session",
                "spring_session_attributes", "flyway_schema_history", "folder", "tag", "resource", "resource_folder", "resource_tag",
                "web_content", "reading_assistance", "workspace_model_credential", "workspace_model_selection", "resource_question",
                "workspace_note", "workspace_note_version", "workspace_note_excerpt", "topic_question",
                "discussion_snapshot", "discussion_comment", "discussion_preparation");
        // 新旧数据库均按版本迁移，重复启动不会重建正文表。
        var migrations = jdbc.sql("select count(*) from " + schema + ".flyway_schema_history where version is not null and success")
                .query(Long.class)
                .single();
        assertThat(migrations).isEqualTo(22);
        // 核验分钟包字段的中文注释已实际写入 PostgreSQL。
        assertThat(jdbc.sql("""
                SELECT col_description('web_content'::regclass, attnum) FROM pg_attribute
                WHERE attrelid='web_content'::regclass
                    AND attname IN ('video_cloud_settled_seconds','video_cloud_unresolved_seconds')
                """).query(String.class).list()).hasSize(2).allMatch(comment -> comment != null && !comment.isBlank());
        // V21 为画面任务的每个业务字段登记中文说明。
        assertThat(jdbc.sql("""
                SELECT count(*) FROM pg_attribute
                WHERE attrelid='video_visual_report'::regclass AND attnum>0 AND NOT attisdropped
                  AND col_description(attrelid, attnum) IS NULL
                """).query(Long.class).single()).isZero();
        // 检查 V20 在 PostgreSQL 实际登记的字段注释，不以迁移源码中的文字代替。
        assertThat(jdbc.sql("""
                SELECT col_description('web_content'::regclass, attnum)
                FROM pg_attribute
                WHERE attrelid='web_content'::regclass AND attname IN ('video_mode', 'video_duration_seconds',
                    'video_cloud_reserved_seconds', 'video_cloud_usage_ms', 'video_cloud_checkpoint')
                """).query(String.class).list()).hasSize(5).allMatch(comment -> comment != null && !comment.isBlank());
        assertThat(jdbc.sql("""
                SELECT col_description('web_content'::regclass, attnum)
                FROM pg_attribute WHERE attrelid='web_content'::regclass AND attname='video_checkpoint'
                """).query(String.class).single()).contains("检查点");
        assertThat(jdbc.sql("""
                SELECT col_description('web_content'::regclass, attnum)
                FROM pg_attribute WHERE attrelid='web_content'::regclass AND attname='video_phase'
                """).query(String.class).single()).contains("本机转写");
        assertThat(jdbc.sql("""
                SELECT col_description('discussion_preparation'::regclass, attnum)
                FROM pg_attribute WHERE attrelid='discussion_preparation'::regclass AND attname='report'
                """).query(String.class).single()).contains("排除原因");
        assertThat(jdbc.sql("""
                SELECT col_description('discussion_comment'::regclass, attnum)
                FROM pg_attribute WHERE attrelid='discussion_comment'::regclass AND attname='parent_source_id'
                """).query(String.class).single()).contains("父评论");
        assertThat(jdbc.sql("""
                SELECT col_description('workspace_note'::regclass, attnum)
                FROM pg_attribute WHERE attrelid='workspace_note'::regclass AND attname='folder_id'
                """).query(String.class).single()).contains("笔记所属专题");
        assertThat(jdbc.sql("""
                SELECT col_description('topic_question'::regclass, attnum)
                FROM pg_attribute WHERE attrelid='topic_question'::regclass AND attname='sources'
                """).query(String.class).single()).contains("正文指纹");
        var excerptComment = jdbc.sql("""
                SELECT col_description(to_regclass(:table), attnum)
                FROM pg_attribute WHERE attrelid=to_regclass(:table) AND attname='body_version'
                """).param("table", schema + ".workspace_note_excerpt").query(String.class).single();
        assertThat(excerptComment).contains("正文指纹");
        var questionComment = jdbc.sql("""
                SELECT col_description(to_regclass(:table), attnum)
                FROM pg_attribute WHERE attrelid=to_regclass(:table) AND attname='body_version'
                """).param("table", schema + ".resource_question").query(String.class).single();
        assertThat(questionComment).contains("正文指纹");
        var description = jdbc.sql("""
                SELECT col_description(to_regclass(:table), a.attnum)
                FROM pg_attribute a WHERE a.attrelid = to_regclass(:table) AND a.attname = 'organization_status'
                """)
                .param("table", schema + ".resource").query(String.class).single();
        assertThat(description).contains("待整理", "已整理");
        var undocumentedReadingColumns = jdbc.sql("""
                SELECT count(*) FROM pg_attribute a
                WHERE a.attrelid = to_regclass(:table) AND a.attnum > 0 AND NOT a.attisdropped
                    AND col_description(a.attrelid, a.attnum) IS NULL
                """).param("table", schema + ".reading_assistance").query(Long.class).single();
        assertThat(undocumentedReadingColumns).isZero();
        var credentialComment = jdbc.sql("""
                SELECT col_description(to_regclass(:table), attnum)
                FROM pg_attribute WHERE attrelid=to_regclass(:table) AND attname='encrypted_key'
                """).param("table", schema + ".workspace_model_credential").query(String.class).single();
        assertThat(credentialComment).contains("密文", "空间");
        var progressComment = jdbc.sql("""
                SELECT col_description(to_regclass(:table), attnum)
                FROM pg_attribute WHERE attrelid=to_regclass(:table) AND attname='retry_at'
                """).param("table", schema + ".reading_assistance").query(String.class).single();
        assertThat(progressComment).contains("重试时间");
        var sourceComment = jdbc.sql("""
                SELECT col_description(to_regclass(:table), attnum)
                FROM pg_attribute WHERE attrelid=to_regclass(:table) AND attname='source_description'
                """).param("table", schema + ".web_content").query(String.class).single();
        assertThat(sourceComment).contains("网页", "简述");

        var uri = URI.create("http://127.0.0.1:" + context.getWebServer().getPort() + "/api/v1/health");
        var request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(5)).GET().build();
        try (var client = HttpClient.newHttpClient()) {
            var response = client.send(request, HttpResponse.BodyHandlers.ofString());
            assertThat(response.statusCode()).isEqualTo(200);
            assertThat(response.body()).contains("\"UP\"");
        }
    }
}
