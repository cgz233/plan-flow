module.exports = {
  apps: [
    {
      name: "planflow",
      script: "npm",
      args: "start",
      instances: "max", // 使用所有 CPU 核心
      exec_mode: "cluster",
      env: {
        NODE_ENV: "production",
        PORT: 3001,
        HOSTNAME: "0.0.0.0",
      },
      // 如果需要指定 .env 文件路径（默认自动读取）
      // env_file: ".env",
      max_memory_restart: "1G",
      log_date_format: "YYYY-MM-DD HH:mm:ss",
      error_file: "logs/error.log",
      out_file: "logs/out.log",
      merge_logs: true,
    },
  ],
};
