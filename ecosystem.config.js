const instances = Number(process.env.PM2_INSTANCES || 1);

module.exports = {
  apps: [
    {
      name: "planflow",
      script: "./node_modules/next/dist/bin/next",
      args: "start -H 0.0.0.0 -p 3001",
      instances,
      exec_mode: instances > 1 ? "cluster" : "fork",
      env: {
        NODE_ENV: "production",
        NEXT_PUBLIC_SITE_URL: "https://plan.cgz233.cn"
      },
      max_memory_restart: process.env.PM2_MAX_MEMORY_RESTART || "512M",
      log_date_format: "YYYY-MM-DD HH:mm:ss",
      error_file: "logs/error.log",
      out_file: "logs/out.log",
      merge_logs: true,
    },
  ],
};
