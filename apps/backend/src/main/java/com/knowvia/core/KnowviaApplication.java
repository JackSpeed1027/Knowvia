package com.knowvia.core;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling // 提取和阅读辅助分别保留独立的开关与调度周期。
public class KnowviaApplication {

    public static void main(String[] args) {
        SpringApplication.run(KnowviaApplication.class, args);
    }
}
