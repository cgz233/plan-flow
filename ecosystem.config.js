module.exports = {
  apps: [
    {
      name: "planflow",
      // ⚠️ 核心修复：必须绕开 npm，直接调用 next 二进制文件
      script: "./node_modules/next/dist/bin/next",
      // ⚠️ 核心修复：直接把 IP 和端口写死在启动参数里，防止分配冲突
      args: "start -H 0.0.0.0 -p 3001",
      instances: "max", // 使用所有 CPU 核心
      exec_mode: "cluster",
      env: {
        NODE_ENV: "production",
        // 注意：PORT 和 HOSTNAME 已经写在 args 里了，这里就不要写了，避免冲突
        NEXT_PUBLIC_SITE_URL: "https://plan.cgz233.cn"
      },
      // 如果需要指定 .env 文件路径（默认自动读取）
      // env_file: ".env",
      max_memory_restart: "512M",

      // ✅ 你新加的日志配置非常棒，我帮你保留下来了：
      log_date_format: "YYYY-MM-DD HH:mm:ss",
      error_file: "logs/error.log",
      out_file: "logs/out.log",
      merge_logs: true,
    },
  ],
};