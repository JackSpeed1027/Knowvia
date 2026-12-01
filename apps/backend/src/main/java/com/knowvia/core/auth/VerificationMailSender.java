package com.knowvia.core.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriComponentsBuilder;

@Component
class VerificationMailSender {
    private static final Logger logger = LoggerFactory.getLogger(VerificationMailSender.class);
    private final JavaMailSender sender;
    private final String origin;
    private final String from;

    VerificationMailSender(JavaMailSender sender, @Value("${knowvia.auth.public-origin}") String origin,
                           @Value("${knowvia.auth.from}") String from) {
        this.sender = sender;
        this.origin = origin;
        this.from = from;
    }

    void send(AuthService.VerificationMail mail) {
        if (mail == null) return;
        String link = UriComponentsBuilder.fromUriString(origin).path("/verify-email")
                .queryParam("token", mail.token()).build().toUriString();
        var message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(mail.email());
        message.setSubject("验证你的 Knowvia 邮箱");
        message.setText("请在 30 分钟内打开下面的链接并确认验证。\n" + link
                + "\n如果你没有注册 Knowvia，请忽略这封邮件。");
        try {
            sender.send(message);
        } catch (MailException failure) {
            // 注册已提交，发信失败后可重发。日志避免记录收件地址和令牌。
            logger.warn("Verification email delivery failed ({})", failure.getClass().getSimpleName());
        }
    }
}
