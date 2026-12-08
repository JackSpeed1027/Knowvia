package com.knowvia.core;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import javax.sql.DataSource;

import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.support.GenericApplicationContext;
import org.springframework.jdbc.core.simple.JdbcClient;

import static org.assertj.core.api.Assertions.assertThat;

/** 为两个应用实例提供共同的隔离 schema，保留测试记录供复查。 */
public final class WorkerAcceptanceDatabase {
    private final String schema = "worker_it_" + UUID.randomUUID().toString().replace("-", "");

    public <T> ConfigurableApplicationContext start(Class<T> fixtureType, T fixture) {
        var context = new SpringApplicationBuilder(KnowviaApplication.class)
                .web(WebApplicationType.SERVLET).profiles("local")
                .initializers(contextToInitialize -> ((GenericApplicationContext) contextToInitialize)
                        .registerBean("workerAcceptanceFixture", fixtureType, () -> fixture,
                                definition -> definition.setPrimary(true)))
                .run("--server.port=0", "--spring.flyway.schemas=" + schema,
                        "--spring.datasource.hikari.schema=" + schema,
                        "--knowvia.web-content.worker-enabled=false", "--knowvia.reading-assistance.worker-enabled=false",
                        "--knowvia.resource-questions.worker-enabled=false", "--knowvia.topic-questions.worker-enabled=false",
                        "--knowvia.model.name=worker-fixture", "--knowvia.model.vault-key-file=");
        try {
            var jdbc = context.getBean(JdbcClient.class);
            assertThat(jdbc.sql("SELECT current_schema()").query(String.class).single()).isEqualTo(schema);
            return context;
        } catch (RuntimeException | AssertionError failure) {
            context.close();
            throw failure;
        }
    }

    public UUID createWorkspace(JdbcClient jdbc) {
        var owner = UUID.randomUUID();
        var space = UUID.randomUUID();
        // 直接准备此 schema 内的外键依赖，任务由真实的业务入口创建。
        jdbc.sql("""
                INSERT INTO app_user(id,email,normalized_email,password_hash)
                VALUES (:id,:email,:email,'fixture')
                """).param("id", owner).param("email", owner + "@example.test").update();
        jdbc.sql("INSERT INTO workspace(id,owner_user_id,name) VALUES (:id,:owner,'Worker 验收')")
                .param("id", space).param("owner", owner).update();
        return space;
    }

    public UUID createResource(JdbcClient jdbc, UUID space) {
        var id = UUID.randomUUID();
        jdbc.sql("""
                INSERT INTO resource(id,workspace_id,url,normalized_url,url_hash,title)
                VALUES (:id,:space,:url,:url,repeat(replace(cast(:id AS text),'-',''),2),'验收资料')
                """).param("id", id).param("space", space).param("url", "https://example.test/" + id).update();
        return id;
    }

    public Connection lockTask(ConfigurableApplicationContext context, String selectForUpdate, UUID id)
            throws SQLException {
        // 独立事务持有排队任务的行锁，以验证 Worker 会跳过锁定行。关闭连接时回滚。
        var connection = context.getBean(DataSource.class).getConnection();
        try {
            connection.setAutoCommit(false);
            try (var statement = connection.prepareStatement(selectForUpdate)) {
                statement.setObject(1, id);
                try (var result = statement.executeQuery()) {
                    assertThat(result.next()).as("锁定测试任务 %s", id).isTrue();
                }
            }
            return connection;
        } catch (SQLException | RuntimeException | AssertionError failure) {
            connection.close();
            throw failure;
        }
    }

    public static void await(CountDownLatch latch) {
        try {
            assertThat(latch.await(15, TimeUnit.SECONDS)).as("等待测试线程到达同步点").isTrue();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new AssertionError("测试线程被中断", interrupted);
        }
    }

    /** 控制外部操作暂停在领取之后、回写之前。 */
    public static final class Gate implements AutoCloseable {
        private final CountDownLatch entered = new CountDownLatch(1);
        private final CountDownLatch released = new CountDownLatch(1);

        public void pause() {
            entered.countDown();
            await(released);
        }

        public void awaitEntered() {
            await(entered);
        }

        @Override
        public void close() {
            released.countDown();
        }
    }
}