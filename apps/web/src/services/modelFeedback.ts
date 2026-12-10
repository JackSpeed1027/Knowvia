/** 各 AI 界面共用分类后的提示。供应商原始响应体留在协议层。 */
export const modelFailureMessages: Record<string, string> = {
  model_connection: "后端未能连接到供应商，请检查网络、代理或证书后重试。",
  model_network: "与供应商的通信中断，无法确认请求是否已被处理。",
  model_timeout: "等待模型响应超时，请稍后重试。",
  model_upstream_timeout: "供应商报告处理超时，请稍后重试。",
  model_auth: "供应商未接受 API 密钥，请检查密钥是否有效，以及是否属于正确的区域。",
  model_permission: "当前密钥或账号没有所选模型的访问权限。",
  model_balance: "供应商报告账户余额不足，请到供应商控制台检查账单。",
  model_quota: "供应商报告账户、组织或项目已达到用量或支出额度，请检查限额与账单。",
  model_rate_limit: "供应商限制了调用频率、并发或短时 Token 用量，请稍后重试。",
  model_quota_or_rate: "供应商报告配额或频率达到限制，请检查控制台用量和速率限制。",
  model_missing: "供应商未找到此模型或当前密钥无法访问，请核对模型名称和权限。",
  model_overloaded: "供应商服务繁忙，请稍后重试。",
  model_unavailable: "供应商服务暂时不可用，请稍后重试。",
  model_request: "供应商拒绝了请求，请检查所选模型及其兼容接口。",
  model_input_limit: "输入超过供应商的内容长度限制。",
  model_content_blocked: "供应商的内容规则阻止了本次生成。",
  invalid_output: "模型返回的内容或段落引用不符合要求。",
  model_output_empty: "模型未返回可用的梗概，请重试。",
  model_output_truncated: "模型输出在完成前已截断，请重试。",
  model_response_format: "模型服务返回了无法读取的响应，请重试。",
  reading_output_format: "模型未按要求生成梗概，请重试。",
  reading_input_too_large: "转录文字超出本次可分析范围，可选择更短的分 P。",
  reading_references_missing: "模型未提供可定位到正文的重点，请重试。",
  not_configured: "当前工作空间没有可用的模型配置。",
  credential_unavailable: "无法读取工作空间的 API 密钥，请检查服务器加密配置。",
  worker_interrupted: "生成多次中断，任务已结束。",
};

export const modelProviderLabels: Record<string, string> = {
  deepseek: "DeepSeek", openai: "OpenAI", qwen: "通义千问", gemini: "Google Gemini",
  groq: "Groq", deployment: "服务器模型",
};
