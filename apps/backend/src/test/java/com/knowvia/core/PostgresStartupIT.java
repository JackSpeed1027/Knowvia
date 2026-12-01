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
        return (ConfigurableWebServerApplicationContext) new SpringApplicationBuilder(KnowviaApplication.class)
                .web(WebApplicationType.SERVLET)
                .profiles("local")
                .run("--server.port=0", "--spring.flyway.schemas=" + schema,
                        "--spring.datasource.hikari.schema=" + schema,
                        "--knowvia.web-content.worker-enabled=false");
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
                "web_content", "reading_assistance", "workspace_model_credential");
        // 新旧数据库均按版本迁移，重复启动不会重建正文表。
        var migrations = jdbc.sql("select count(*) from " + schema + ".flyway_schema_history where version in ('1', '2', '3', '4', '5', '6', '7', '8', '9') and success")
                .query(Long.class)
                .single();
        assertThat(migrations).isEqualTo(9);
        var description = jdbc.sql("""
                SELECT col_description(to_regclass(:table), a.attnum)
                FROM pg_attribute a WHERE a.attrelid = to_regclass(:table) AND a.attname = 'organization_status'
                """)
                .param("table", schema + ".resource").query(String.class).single();
        assertThat(description).contains("待整理", "已整理");
        var readingComments = jdbc.sql("""
                SELECT count(*) FROM pg_attribute a
                WHERE a.attrelid = to_regclass(:table) AND a.attnum > 0 AND NOT a.attisdropped
                    AND col_description(a.attrelid, a.attnum) IS NOT NULL
                """).param("table", schema + ".reading_assistance").query(Long.class).single();
        assertThat(readingComments).isEqualTo(11);
        var credentialComment = jdbc.sql("""
                SELECT col_description(to_regclass(:table), attnum)
                FROM pg_attribute WHERE attrelid=to_regclass(:table) AND attname='encrypted_key'
                """).param("table", schema + ".workspace_model_credential").query(String.class).single();
        assertThat(credentialComment).contains("密文", "空间");

        var uri = URI.create("http://127.0.0.1:" + context.getWebServer().getPort() + "/api/v1/health");
        var request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(5)).GET().build();
        try (var client = HttpClient.newHttpClient()) {
            var response = client.send(request, HttpResponse.BodyHandlers.ofString());
            assertThat(response.statusCode()).isEqualTo(200);
            assertThat(response.body()).contains("\"UP\"");
        }
    }
}
